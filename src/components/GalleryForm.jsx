import { useState } from 'react';

export default function GalleryForm() {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [images, setImages] = useState([]);

  function handleFiles(e) {
    const files = Array.from(e.target.files);

    const mapped = files.map(file => ({
      id: crypto.randomUUID(),
      file,
      preview: URL.createObjectURL(file),
      alt: '',
      status: 'idle',
    }));

    setImages(prev => [...prev, ...mapped]);
  }

  function updateAlt(id, value) {
    setImages(prev =>
      prev.map(img =>
        img.id === id ? { ...img, alt: value } : img
      )
    );
  }

  function removeImage(id) {
    setImages(prev => prev.filter(img => img.id !== id));
  }

  function submit(e) {
    e.preventDefault();

    if (!title.trim()) {
      alert('Title is required');
      return;
    }

    if (images.some(img => !img.alt.trim())) {
      alert('All images must have alt text');
      return;
    }

    console.log({
      title,
      description,
      images,
    });
  }

  return (
    <form onSubmit={submit} className="space-y-6 max-w-3xl">
      {/* Title */}
      <div>
        <label className="block text-sm font-medium mb-1">
          Title
        </label>
        <input
          type="text"
          className="w-full border rounded px-3 py-2"
          value={title}
          onChange={e => setTitle(e.target.value)}
        />
      </div>

      {/* Description */}
      <div>
        <label className="block text-sm font-medium mb-1">
          Description
        </label>
        <textarea
          className="w-full border rounded px-3 py-2"
          rows="4"
          value={description}
          onChange={e => setDescription(e.target.value)}
        />
      </div>

      {/* Image uploader */}
      <div>
        <label className="block text-sm font-medium mb-2">
          Upload Images
        </label>

        <input
          type="file"
          multiple
          accept="image/*"
          onChange={handleFiles}
        />
      </div>

      {/* Image previews */}
      {images.length > 0 && (
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          {images.map(img => (
            <div key={img.id} className="border rounded p-2 space-y-2">
              <img
                src={img.preview}
                alt=""
                className="w-full h-40 object-cover rounded"
              />

              <input
                type="text"
                placeholder="Alt text"
                className="w-full border rounded px-2 py-1 text-sm"
                value={img.alt}
                onChange={e => updateAlt(img.id, e.target.value)}
              />

              <button
                type="button"
                className="text-xs text-red-600"
                onClick={() => removeImage(img.id)}
              >
                Remove
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Submit */}
      <button
        type="submit"
        className="bg-black text-white px-6 py-2 rounded"
      >
        Save
      </button>
    </form>
  );
}
