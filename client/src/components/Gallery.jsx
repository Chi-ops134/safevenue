import { useState } from 'react';
import { imageUrl } from '../lib/api.js';

export default function Gallery({ images, name }) {
  const [active, setActive] = useState(0);
  if (!images.length) return <div className="gallery-main img-placeholder">No photos yet</div>;
  const current = images[Math.min(active, images.length - 1)];
  return (
    <div className="gallery">
      <figure className="gallery-main">
        <img src={imageUrl(current.url)} alt={`${name}: ${current.caption || `photo ${active + 1}`}`} />
        {current.caption && <figcaption>{current.caption}</figcaption>}
      </figure>
      {images.length > 1 && (
        <div className="gallery-thumbs" role="group" aria-label="Choose photo">
          {images.map((img, i) => (
            <button
              key={img.id} type="button" className={i === active ? 'active' : ''}
              aria-label={`Show photo ${i + 1}${img.caption ? `: ${img.caption}` : ''}`} aria-pressed={i === active}
              onClick={() => setActive(i)}
            >
              <img src={imageUrl(img.url)} alt="" loading="lazy" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
