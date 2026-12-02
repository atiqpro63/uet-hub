"use client";

import { FormEvent, useState } from "react";
import { createClient } from "@/lib/supabase/client";

const maxBytes = 25 * 1024 * 1024;
const acceptedTypes = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "text/plain",
  "image/png",
  "image/jpeg",
]);

export function StudyMaterialForm({ offeringId }: { offeringId: string }) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const title = String(formData.get("title") ?? "").trim();
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0 || !title || title.length > 160) {
      setMessage("Enter a title and choose a file.");
      return;
    }
    if (file.size > maxBytes) {
      setMessage("Choose a file under 25 MB.");
      return;
    }
    if (!acceptedTypes.has(file.type)) {
      setMessage("Use a PDF, Word, PowerPoint, text, PNG, or JPEG file.");
      return;
    }

    setBusy(true);
    setMessage("");
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      setMessage("Sign in again before uploading a class file.");
      setBusy(false);
      return;
    }
    const extension = file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "file";
    const path = `${offeringId}/${crypto.randomUUID()}.${extension}`;
    const { error: uploadError } = await supabase.storage.from("class-study-materials")
      .upload(path, file, { contentType: file.type, upsert: false });
    if (uploadError) {
      setMessage("The file could not be uploaded. Check your class access and try again.");
      setBusy(false);
      return;
    }

    const { error: rowError } = await supabase.from("department_resources").insert({
      title,
      resource_type: `${extension.toUpperCase()} FILE`,
      resource_url: path,
      course_offering_id: offeringId,
      uploaded_by: user.id,
    });
    if (rowError) {
      await supabase.storage.from("class-study-materials").remove([path]);
      setMessage("The upload could not be added to the class materials list.");
      setBusy(false);
      return;
    }

    window.location.assign("/dashboard/updates?uploaded=1");
  }

  return (
    <form className="learning-form" onSubmit={upload}>
      <h3>Share study material</h3>
      <input type="hidden" name="course_offering_id" value={offeringId} />
      <label>Title<input name="title" maxLength={160} required /></label>
      <label>File<input name="file" type="file" accept=".pdf,.doc,.docx,.ppt,.pptx,.txt,.png,.jpg,.jpeg" required /></label>
      <small>PDF, Word, PowerPoint, text, or image · up to 25 MB</small>
      <button className="button button-primary" type="submit" disabled={busy}>{busy ? "Uploading…" : "Upload material →"}</button>
      {message && <p className="notice error-notice" role="alert">{message}</p>}
    </form>
  );
}
