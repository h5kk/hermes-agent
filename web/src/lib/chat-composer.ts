const IMAGE_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".gif", ".webp", ".bmp", ".heic", ".heif"]);

export interface ComposerMessageLike {
  content: string;
  id: string;
  role: "assistant" | "system" | "user";
}

export function isImageAttachmentFile(file: Pick<File, "name" | "type">): boolean {
  const type = (file.type || "").toLowerCase();
  if (type.startsWith("image/")) return true;
  const name = (file.name || "").toLowerCase();
  const dot = name.lastIndexOf(".");
  return dot >= 0 && IMAGE_EXTENSIONS.has(name.slice(dot));
}

export function composePromptForSubmit(text: string, imageCount: number): string {
  const trimmed = text.trim();
  if (trimmed) return trimmed;
  if (imageCount <= 0) return "";
  return imageCount === 1 ? "What do you see in this image?" : "What do you see in these images?";
}

export function mergeSessionMessagesPreservingLocal<T extends ComposerMessageLike>(
  serverMessages: T[],
  localMessages: T[],
): T[] {
  if (serverMessages.length >= localMessages.length) return serverMessages;
  if (serverMessages.length === 0) return localMessages;

  const merged = [...serverMessages];
  for (const local of localMessages) {
    const exists = merged.some(
      (server) => server.role === local.role && server.content === local.content,
    );
    if (!exists) merged.push(local);
  }
  return merged;
}
