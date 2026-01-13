import { useForm, useFieldArray } from "react-hook-form"
import { z } from "zod"
import { zodResolver } from "@hookform/resolvers/zod"
import { toast } from "sonner"
import { useRef } from "react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Card, CardContent } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { uploadImages, uploadVideoWithPortrait } from "@/api/api"
import { resolveTerms } from "@/api/wpTaxonomies"

const API = window.WP_REACT.api
const NONCE = window.WP_REACT.nonce

/* ---------------- Schema ---------------- */

const imageSchema = z.object({
  file: z.any(),
  alt: z.string().min(1, "Alt text is required"),
  preview: z.string(),
})

const videoSchema = z.object({
  file: z.any(),
  title: z.string().optional(),
  portrait_video: z.enum(["YES", "NO"]).default("NO"),
})

const formSchema = z.object({
  title: z.string().min(5, "Title is required"),
  city_state: z.string().optional(),
  starting_date: z.string(),
  completion_date: z.string().optional(),
  affected_areas: z.string().optional(),
  property_type: z.string(),
  customer_situation: z.string().optional(),
  customer_questions: z.array(
    z.object({
      question: z.string(),
      answer: z.string().optional(),
    })
  ),
  proposed_solution: z.string().optional(),
  service_type: z.string().optional(),
  services_rendered: z.string().optional(),
  tags: z.string().optional(),
  featured_image: imageSchema.optional(),
  gallery_before: z.array(imageSchema),
  gallery_progress: z.array(imageSchema),
  gallery_after: z.array(imageSchema),
  video_gallery: z.array(videoSchema),
})

/* ---------------- Component ---------------- */

export default function EngagementForm() {
  const allPreviews = useRef([])
  
  // Refs for file inputs
  const featuredImageInputRef = useRef(null)
  const beforeInputRef = useRef(null)
  const progressInputRef = useRef(null)
  const afterInputRef = useRef(null)
  const videoInputRef = useRef(null)

  const {
    register,
    control,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors },
  } = useForm({
        resolver: zodResolver(formSchema),
        defaultValues: {
          title: "",
          city_state: "",
          starting_date: "",
          completion_date: "",
          affected_areas: "",
          property_type: "",
          customer_situation: "",
          proposed_solution: "",
          service_type: "",
          services_rendered: "",
          tags: "",
          customer_questions: [{ question: "", answer: "" }],
          featured_image: undefined,
          gallery_before: [],
          gallery_progress: [],
          gallery_after: [],
          video_gallery: [],
    },
  })

  const questions = useFieldArray({
    control,
    name: "customer_questions",
  })

  /* -------- Gallery helpers -------- */

  const addImages = (field, files) => {
    const mapped = Array.from(files).map(file => {
      const preview = URL.createObjectURL(file)
      allPreviews.current.push(preview)
      return {
        file,
        alt: "",
        preview,
      }
    })

    setValue(field, [...(watch(field) || []), ...mapped])
  }

  const updateAlt = (field, index, value) => {
    const copy = [...watch(field)]
    copy[index].alt = value
    setValue(field, copy)
  }

  const removeImage = (field, index) => {
    const copy = [...watch(field)]
    // Revoke the preview URL
    if (copy[index]?.preview) {
      URL.revokeObjectURL(copy[index].preview)
      // Remove from tracking
      const indexInTracking = allPreviews.current.indexOf(copy[index].preview)
      if (indexInTracking > -1) {
        allPreviews.current.splice(indexInTracking, 1)
      }
    }
    copy.splice(index, 1)
    setValue(field, copy)
  }

  /* -------- Video gallery helpers -------- */

  const addVideos = (files) => {
    const mapped = Array.from(files).map(file => ({
      file,
      title: "",
      portrait_video: "NO", // Default value
    }))

    setValue("video_gallery", [...(watch("video_gallery") || []), ...mapped])
  }

  const updateVideoTitle = (index, value) => {
    const copy = [...watch("video_gallery")]
    copy[index].title = value
    setValue("video_gallery", copy)
  }

  const updatePortraitVideo = (index, value) => {
    const copy = [...watch("video_gallery")]
    copy[index].portrait_video = value
    setValue("video_gallery", copy)
  }

  const removeVideo = (index) => {
    const copy = [...watch("video_gallery")]
    copy.splice(index, 1)
    setValue("video_gallery", copy)
  }

  /* -------- Clear file inputs -------- */

  const clearAllFileInputs = () => {
    // Clear all file input refs
    if (featuredImageInputRef.current) {
      featuredImageInputRef.current.value = ''
    }
    if (beforeInputRef.current) {
      beforeInputRef.current.value = ''
    }
    if (progressInputRef.current) {
      progressInputRef.current.value = ''
    }
    if (afterInputRef.current) {
      afterInputRef.current.value = ''
    }
    if (videoInputRef.current) {
      videoInputRef.current.value = ''
    }
  }

  /* -------- Submit -------- */

  const onSubmit = async (data) => {
    console.log("Submitting formdata:", data)
    try {
      toast.loading("Creating post...")

      // 1. Create post
      const postForm = new FormData()
      postForm.append("title", data.title)
      postForm.append("status", "publish")

      const postRes = await fetch(
        `${API}wp/v2/engagement/v1`,
        {
          method: "POST",
          credentials: "include",
          headers: {
            "X-WP-Nonce": NONCE
          },
          body: postForm,
        }
      )


      if (!postRes.ok) throw new Error("Post creation failed")
      const postJson = await postRes.json()
      const postId = postJson.id

      /* ---------- Resolve taxonomies ---------- */
      toast.loading("Processing tags...")

      const serviceTypeIds = await resolveTerms("service-type", data.service_type)
      const serviceIds = await resolveTerms("service", data.services_rendered)
      const tagIds = await resolveTerms("tags", data.tags)

      /* ---------- Save ACF + taxonomies ---------- */
      // First, update basic ACF fields
      await fetch(
        `${API}wp/v2/engagement/v1/${postId}`,
        {
          method: "POST",
          credentials: "include",
          headers: {
            "X-WP-Nonce": NONCE,
            "content-type": "application/json",
          },
          body: JSON.stringify({
            acf: {
              city_state: data.city_state || "",
              starting_date: data.starting_date || "",
              completion_date: data.completion_date || "",
              affected_areas: data.affected_areas || "",
              property_type: data.property_type || "",
              customer_situation: data.customer_situation || "",
              proposed_solution: data.proposed_solution || "",
              customer_questions: data.customer_questions.map(q => ({
                question: q.question,
                answer: q.answer || "",
              })),
            },
            "service-type": serviceTypeIds,
            service: serviceIds,
            tags: tagIds,
          }),
        }
      )

      toast.loading("Uploading media...")

      const uploadPromises = []

      /* ---------------- Featured Image ---------------- */
      if (data.featured_image) {
        uploadPromises.push(
          uploadImages(
            postId,
            "",
            [data.featured_image],
            "featured"
          )
        )
      }

      /* ---------------- Galleries ---------------- */
      if (data.gallery_before?.length > 0) {
        uploadPromises.push(
          uploadImages(postId, "before", data.gallery_before, "gallery")
        )
      }

      if (data.gallery_progress?.length > 0) {
        uploadPromises.push(
          uploadImages(postId, "progress", data.gallery_progress, "gallery")
        )
      }

      if (data.gallery_after?.length > 0) {
        uploadPromises.push(
          uploadImages(postId, "after", data.gallery_after, "gallery")
        )
      }

      /* ---------------- Videos ---------------- */
      if (data.video_gallery?.length > 0) {
        // We need to send portrait_video to backend
        // Update uploadVideo function to accept portrait_video parameter
        data.video_gallery.forEach(video => {
          // Create FormData for each video
          const videoFormData = new FormData()
          videoFormData.append("file", video.file)
          videoFormData.append("post_id", postId.toString())
          videoFormData.append("portrait_video", video.portrait_video)
          if (video.title) {
            videoFormData.append("title", video.title)
          }
          
          // Since your current uploadVideo doesn't accept portrait_video,
          // we'll need to modify it or use a different approach
          uploadPromises.push(uploadVideoWithPortrait(postId, video.file, video.title, video.portrait_video))
        })
      }

      await Promise.all(uploadPromises)

      toast.success("Engagement created successfully")

      // Cleanup preview URLs
      allPreviews.current.forEach(url => {
        try {
          URL.revokeObjectURL(url)
        } catch (e) {
          console.warn("Failed to revoke URL:", e)
        }
      })
      allPreviews.current = []

      // Clear all file inputs
      clearAllFileInputs()

      // Reset form to default values
      reset({
        title: "",
        city_state: "",
        starting_date: "",
        completion_date: "",
        affected_areas: "",
        property_type: "",
        customer_situation: "",
        proposed_solution: "",
        service_type: "",
        services_rendered: "",
        tags: "",
        customer_questions: [{ question: "", answer: "" }],
        featured_image: undefined,
        gallery_before: [],
        gallery_progress: [],
        gallery_after: [],
        video_gallery: [],
      })

    } catch (err) {
      console.error(err)
      toast.error(err.message || "Something went wrong")
    }
  }

  /* ---------------- UI ---------------- */

  return (
    <>
      <form
        onSubmit={handleSubmit(onSubmit)}
        className="max-w-3xl mx-auto px-3 pb-28 space-y-6"
      >
        {/* ---------- Title ---------- */}
        <Card>
          <CardContent className="pt-6 space-y-2">
            <Label>Post Title</Label>
            <Input {...register("title")} placeholder="Enter title" />
          </CardContent>
        </Card>

        {/* ---------- Basic Info ---------- */}
        <Card>
          <CardContent className="pt-6 space-y-4">
            <div>
              <Label>City, State</Label>
              <Input {...register("city_state")} />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Starting Date</Label>
                <Input type="date" {...register("starting_date")} />
              </div>
              <div>
                <Label>Completion Date</Label>
                <Input type="date" {...register("completion_date")} />
              </div>
            </div>

            <div>
              <Label>Affected Areas</Label>
              <Input {...register("affected_areas")} />
            </div>

            <div>
              <Label>Property Type</Label>
              <Select onValueChange={(v) => setValue("property_type", v)}>
                <SelectTrigger>
                  <SelectValue placeholder="Select property type" />
                </SelectTrigger>
                <SelectContent>
                  {[
                    "House",
                    "Apartment",
                    "Condominium",
                    "Townhome",
                    "Business",
                    "School",
                    "Vehicle",
                    "Other",
                  ].map((t) => (
                    <SelectItem key={t} value={t}>
                      {t}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label>Customer Situation</Label>
              <Textarea rows={3} {...register("customer_situation")} />
            </div>
          </CardContent>
        </Card>

        {/* ---------- Questions Repeater ---------- */}
        <Card>
          <CardContent className="pt-6 space-y-4">
            <Label>Customer Questions</Label>

            {questions.fields.map((item, index) => (
              <div key={item.id} className="space-y-2 border rounded p-3">
                <Input
                  placeholder="Question"
                  {...register(`customer_questions.${index}.question`)}
                />
                <Textarea
                  rows={2}
                  placeholder="Answer"
                  {...register(`customer_questions.${index}.answer`)}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => questions.remove(index)}
                >
                  Remove
                </Button>
              </div>
            ))}

            <Button
              type="button"
              variant="outline"
              onClick={() =>
                questions.append({ question: "", answer: "" })
              }
            >
              Add Question
            </Button>
          </CardContent>
        </Card>

        {/* ---------- Proposed Solution ---------- */}
        <Card>
          <CardContent className="pt-6 space-y-2">
            <Label>Proposed Solution</Label>
            <Textarea rows={3} {...register("proposed_solution")} />
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6 space-y-3">
            <Label>Service Types</Label>
            <Input {...register("service_type")} placeholder="Restoration, Repair" />

            <Label>Services Rendered</Label>
            <Input {...register("services_rendered")} placeholder="Water Cleanup, Mold Removal" />

            <Label>Tags</Label>
            <Input {...register("tags")} placeholder="Flood, Insurance, Emergency" />
          </CardContent>
        </Card>

        {/* ---------- Featured Image ---------- */}
        <Card>
          <CardContent className="pt-6 space-y-3">
            <Label>Featured Image</Label>
            <Input
              type="file"
              accept="image/*"
              ref={featuredImageInputRef}
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (!file) return

                const preview = URL.createObjectURL(file)
                allPreviews.current.push(preview)

                setValue("featured_image", {
                  file,
                  alt: "",
                  preview,
                })
              }}
            />

            {watch("featured_image") && (
              <div className="space-y-2">
                <img
                  src={watch("featured_image").preview}
                  className="h-40 w-full object-cover rounded"
                  alt="Featured preview"
                />
                <Input
                  placeholder="Describe image"
                  value={watch("featured_image").alt}
                  onChange={(e) =>
                    setValue("featured_image.alt", e.target.value)
                  }
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    // Revoke preview URL
                    if (watch("featured_image")?.preview) {
                      URL.revokeObjectURL(watch("featured_image").preview)
                      // Remove from tracking
                      const index = allPreviews.current.indexOf(watch("featured_image").preview)
                      if (index > -1) {
                        allPreviews.current.splice(index, 1)
                      }
                    }
                    // Clear form value
                    setValue("featured_image", undefined)
                    // Clear file input
                    if (featuredImageInputRef.current) {
                      featuredImageInputRef.current.value = ''
                    }
                  }}
                >
                  Remove
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        {/* ---------- Galleries ---------- */}
        {[
          { label: "Before Photos", field: "gallery_before", ref: beforeInputRef },
          { label: "Progress Photos", field: "gallery_progress", ref: progressInputRef },
          { label: "After Photos", field: "gallery_after", ref: afterInputRef },
        ].map(({ label, field, ref }) => (
          <Card key={field}>
            <CardContent className="pt-6 space-y-3">
              <Label>{label}</Label>
              <Input
                type="file"
                multiple
                accept="image/*"
                ref={ref}
                onChange={(e) =>
                  addImages(field, e.target.files)
                }
              />

              <div className="grid grid-cols-2 gap-3">
                {watch(field).map((img, i) => (
                  <div key={i} className="space-y-2">
                    <img
                      src={img.preview}
                      className="h-28 w-full rounded object-cover"
                      alt={`${label} preview ${i + 1}`}
                    />
                    <Input
                      placeholder="Describe photo"
                      value={img.alt}
                      onChange={(e) =>
                        updateAlt(field, i, e.target.value)
                      }
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => removeImage(field, i)}
                    >
                      Remove
                    </Button>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        ))}

        {/* ---------- Video Gallery ---------- */}
        <Card>
          <CardContent className="pt-6 space-y-4">
            <Label>Video Gallery (MP4)</Label>
            <Input
              type="file"
              multiple
              accept="video/mp4"
              ref={videoInputRef}
              onChange={(e) => addVideos(e.target.files)}
            />
            
            {/* Display selected video files with portrait option */}
            {watch("video_gallery")?.length > 0 && (
              <div className="space-y-4 mt-4">
                <Label>Selected Videos:</Label>
                {watch("video_gallery").map((video, i) => (
                  <div key={i} className="p-4 border rounded space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium truncate flex-1">
                        {video.file.name}
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => removeVideo(i)}
                      >
                        Remove
                      </Button>
                    </div>
                    
                    {/* Video Title */}
                    <div>
                      <Label htmlFor={`video-title-${i}`} className="text-sm">Video Title (Optional)</Label>
                      <Input
                        id={`video-title-${i}`}
                        placeholder="Enter video title"
                        value={video.title || ""}
                        onChange={(e) => updateVideoTitle(i, e.target.value)}
                        className="mt-1"
                      />
                    </div>
                    
                    {/* Portrait Video Radio */}
                    <div>
                      <Label className="text-sm">Is this a portrait video?</Label>
                      <RadioGroup
                        value={video.portrait_video}
                        onValueChange={(value) => updatePortraitVideo(i, value)}
                        className="flex space-x-4 mt-2"
                      >
                        <div className="flex items-center space-x-2">
                          <RadioGroupItem value="NO" id={`portrait-no-${i}`} />
                          <Label htmlFor={`portrait-no-${i}`} className="text-sm font-normal">
                            No (Landscape)
                          </Label>
                        </div>
                        <div className="flex items-center space-x-2">
                          <RadioGroupItem value="YES" id={`portrait-yes-${i}`} />
                          <Label htmlFor={`portrait-yes-${i}`} className="text-sm font-normal">
                            Yes (Portrait)
                          </Label>
                        </div>
                      </RadioGroup>
                      <p className="text-xs text-muted-foreground mt-1">
                        Select "Yes" if this video was recorded in portrait/vertical orientation.
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </form>

      {/* ---------- Floating Submit ---------- */}
      <div className="fixed bottom-0 left-0 right-0 border-t bg-background p-3">
        <Button
          className="w-full"
          onClick={handleSubmit(onSubmit)}
        >
          Submit Engagement
        </Button>
      </div>
    </>
  )
}