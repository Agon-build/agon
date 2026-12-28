// X / Twitter uses the same card as the Open Graph image. Re-export so the
// summary_large_image card gets a populated twitter:image without duplicating
// the design. The picture's address comes from this file, and X keeps an old picture for as long
// as the address stays the same, so edit this line when the card changes: landing design, 2026-12-28.
export { default, alt, size, contentType } from "./opengraph-image";
