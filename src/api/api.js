const API = window.WP_REACT.api
const NONCE = window.WP_REACT.nonce

async function uploadImages(postId, galleryType, files, context = "gallery") {
  if (!files.length) return []

  const fd = new FormData()
  fd.append("post_id", postId)
  fd.append("gallery_type", galleryType || "")
  fd.append("context", context)

  files.forEach((img) => {
    fd.append("file[]", img.file)
    fd.append("alt[]", img.alt || "")
  })

  const res = await fetch(`${API}engagement/v1/upload/image`, {
    method: "POST",
    headers: {
      "X-WP-Nonce": NONCE
    },
    body: fd
  })

  const data = await res.json()
  if (!res.ok) throw new Error(data.message || "Image upload failed")

  return data
}

async function uploadVideo(postId, file, title = "", portrait_video = "NO") {
  const fd = new FormData()
  fd.append("post_id", postId)
  fd.append("file", file)
  fd.append("title", title)
  fd.append("portrait_video", portrait_video)

  const res = await fetch(`${API}engagement/v1/upload/video`, {
    method: "POST",
    headers: {
      "X-WP-Nonce": NONCE
    },
    body: fd
  })

  const data = await res.json()
  if (!res.ok) throw new Error(data.message || "Video upload failed")

  return data
}

function uploadVideoWithPortrait(postId, file, title = "", portrait_video = "NO") {
  return uploadVideo(postId, file, title, portrait_video)
}

export { uploadImages, uploadVideo, uploadVideoWithPortrait }
