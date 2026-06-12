-- Paginated, server-side filtered item feed (TODO §6)
--
-- Replaces the current client-side filtering (category + distance) with a
-- single RPC that:
--   1. Filters by category (optional)
--   2. Filters by distance from user position (optional, uses Haversine)
--   3. Returns only 'available' items (RLS still applies)
--   4. Supports keyset (cursor) pagination for efficient infinite scroll
--   5. Returns a total_count for the unfiltered matching set
--
-- Cursor-based approach: instead of OFFSET (which degrades on large tables),
-- we paginate by (created_at, id) tuple. This gives stable, performant pages
-- even as new items are inserted.

CREATE OR REPLACE FUNCTION public.get_items_paginated(
  p_limit integer DEFAULT 20,
  p_cursor_created_at timestamptz DEFAULT NULL,
  p_cursor_id uuid DEFAULT NULL,
  p_category text DEFAULT NULL,
  p_user_lat double precision DEFAULT NULL,
  p_user_lng double precision DEFAULT NULL,
  p_radius_km double precision DEFAULT NULL
)
RETURNS json
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_total integer;
  v_items json;
BEGIN
  -- Count total matching rows (without distance filter, for badge/pagination UI)
  SELECT count(*)
    INTO v_total
  FROM public.items i
  WHERE i.status = 'available'
    AND (p_category IS NULL OR p_category = 'all' OR i.category = p_category);

  -- Fetch paginated items with optional server-side distance filter
  SELECT json_agg(t)
  INTO v_items
  FROM (
    SELECT
      i.id,
      i.user_id,
      i.title,
      i.description,
      i.image_url,
      i.image_urls,
      i.address,
      i.latitude,
      i.longitude,
      i.status,
      i.created_at,
      i.category,
      -- Compute distance only when user position is provided
      CASE
        WHEN p_user_lat IS NOT NULL AND p_user_lng IS NOT NULL THEN
          round((
            6371 * acos(
              cos(radians(p_user_lat)) * cos(radians(i.latitude)) *
              cos(radians(i.longitude) - radians(p_user_lng)) +
              sin(radians(p_user_lat)) * sin(radians(i.latitude))
            )
          )::numeric, 1)
        ELSE NULL
      END AS distance_km,
      v_total AS total_count
    FROM public.items i
    WHERE i.status = 'available'
      AND (p_category IS NULL OR p_category = 'all' OR i.category = p_category)
      -- Keyset cursor: return rows after the cursor tuple
      AND (
        p_cursor_created_at IS NULL
        OR i.created_at < p_cursor_created_at
        OR (i.created_at = p_cursor_created_at AND i.id > p_cursor_id)
      )
      -- Server-side distance filter
      AND (
        p_user_lat IS NULL
        OR p_user_lng IS NULL
        OR p_radius_km IS NULL
        OR (
          6371 * acos(
            cos(radians(p_user_lat)) * cos(radians(i.latitude)) *
            cos(radians(i.longitude) - radians(p_user_lng)) +
            sin(radians(p_user_lat)) * sin(radians(i.latitude))
          )
        ) <= p_radius_km
      )
    ORDER BY i.created_at DESC, i.id ASC
    LIMIT p_limit
  ) t;

  RETURN json_build_object(
    'items', coalesce(v_items, '[]'::json),
    'total_count', v_total,
    'has_more', json_array_length(coalesce(v_items, '[]'::json)) = p_limit
  );
END;
$$;

COMMENT ON FUNCTION public.get_items_paginated IS
  'Server-side filtered, cursor-paginated item feed. Filters: category, distance (Haversine). Pagination: keyset (created_at, id). Returns {items, total_count, has_more}.';
