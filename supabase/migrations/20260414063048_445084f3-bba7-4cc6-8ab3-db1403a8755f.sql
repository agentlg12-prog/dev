
DROP POLICY "Anyone can view item images" ON storage.objects;

CREATE POLICY "Anyone can view item images"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'item-images' AND auth.role() = 'authenticated');
