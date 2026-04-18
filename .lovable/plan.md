
## Carosello immagini per oggetto

### Cambiamenti DB
- Aggiungere colonna `image_urls text[]` a `items` (manteniamo `image_url` per retro-compatibilità: prima immagine = thumbnail)
- Migration: backfill `image_urls = ARRAY[image_url]` per oggetti esistenti

### Frontend
- **PublishItem**: permettere upload multipli (input `multiple`), preview di tutte, salvare array in `image_urls` (e `image_url` = prima)
- **ItemDetail**: sostituire singolo `<img>` con shadcn `Carousel` + dots/indicators, usando `image_urls` (fallback a `[image_url]`)
- **ItemCard / Index**: continuano a usare `image_url` (thumbnail) — nessun cambio

### File
- Migration SQL
- `src/pages/PublishItem.tsx`
- `src/pages/ItemDetail.tsx`
- `src/hooks/useItems.ts` (aggiungere `image_urls` al type Item)
