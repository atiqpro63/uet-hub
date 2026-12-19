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

function isGoogleDriveUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:"
      && ["drive.google.com", "docs.google.com"].includes(url.hostname);
  } catch {
    return false;
  }
}

export function StudyMaterialForm({ offeringId }: { offeringId: string }) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const baseTitle = String(formData.get("title") ?? "").trim();
    const week = String(formData.get("week") ?? "").trim();
    const title = week ? `Week ${week} · ${baseTitle}` : baseTitle;
    const file = formData.get("file");
    const driveUrl = String(formData.get("drive_url") ?? "").trim();
    const hasFile = file instanceof File && file.size > 0;

    if (!baseTitle || title.length > 160 || (week && (!/^\d+$/.test(week) || Number(week) < 1 || Number(week) > 53)) || hasFile === Boolean(driveUrl)) {
      setMessage("Enter a title and provide either one file or one Google Drive link.");
      return;
    }
    if (driveUrl && !isGoogleDriveUrl(driveUrl)) {
      setMessage("Use a secure Google Drive or Google Docs share link.");
      return;
    }
    if (hasFile && file instanceof File && file.size > maxBytes) {
      setMessage("Choose a file under 25 MB.");
      return;
    }
    if (hasFile && file instanceof File && !acceptedTypes.has(file.type)) {
      setMessage("Use a PDF, Word, PowerPoint, text, PNG, or JPEG file.");
      return;
    }

    setBusy(true);
    setMessage("");
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      setMessage("Sign in again before adding class material.");
      setBusy(false);
      return;
    }

    let resourceUrl = driveUrl;
    let resourceType = "GOOGLE DRIVE LINK";
    let uploadedPath: string | null = null;

    if (hasFile && file instanceof File) {
      const extension = file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "file";
      uploadedPath = `${offeringId}/${crypto.randomUUID()}.${extension}`;
      const { error: uploadError } = await supabase.storage.from("class-study-materials")
        .upload(uploadedPath, file, { contentType: file.type, upsert: false });
      if (uploadError) {
        setMessage("The file could not be uploaded. Check your class access and try again.");
        setBusy(false);
        return;
      }
      resourceUrl = uploadedPath;
      resourceType = `${extension.toUpperCase()} FILE`;
    }

    const { error: rowError } = await supabase.from("department_resources").insert({
      title,
      resource_type: resourceType,
      resource_url: resourceUrl,
      course_offering_id: offeringId,
      uploaded_by: user.id,
    });
    if (rowError) {
      if (uploadedPath) await supabase.storage.from("class-study-materials").remove([uploadedPath]);
      setMessage("The resource could not be added. Check that you are assigned as course staff.");
      setBusy(false);
      return;
    }

    window.location.assign("/dashboard/updates?uploaded=1");
  }

  return (
    <form className="learning-form" onSubmit={upload}>
      <h3>Share study material</h3>
      <input type="hidden" name="course_offering_id" value={offeringId} />
      <label>Title<input name="title" maxLength={145} required /></label>
      <label>Lecture week (optional)<input name="week" type="number" min="1" max="53" step="1" placeholder="e.g. 4" /></label>
      <label>Upload a file (PDF, Word, PowerPoint, text, PNG, or JPEG · up to 25 MB)
        <input name="file" type="file" accept=".pdf,.doc,.docx,.ppt,.pptx,.txt,.png,.jpg,.jpeg" />
      </label>
      <p className="resource-intro">Or add a Google Drive or Google Docs share link. Set the file’s sharing access so your class can open it.</p>
      <label>Google Drive link<input name="drive_url" type="url" placeholder="https://drive.google.com/…" /></label>
      <button className="button button-primary" type="submit" disabled={busy}>{busy ? "Adding…" : "Add resource →"}</button>
      {message && <p className="notice error-notice" role="alert">{message}</p>}
    </form>
  );
}
