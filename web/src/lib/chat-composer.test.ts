import { describe, expect, it } from "vitest";

import {
  composePromptForSubmit,
  isImageAttachmentFile,
  mergeSessionMessagesPreservingLocal,
} from "@/lib/chat-composer";

describe("isImageAttachmentFile", () => {
  it("accepts pasted images by MIME type", () => {
    expect(isImageAttachmentFile({ name: "clipboard", type: "image/png" })).toBe(true);
  });

  it("accepts dragged image files by extension when MIME is missing", () => {
    expect(isImageAttachmentFile({ name: "screenshot.webp", type: "" })).toBe(true);
  });

  it("rejects non-image files", () => {
    expect(isImageAttachmentFile({ name: "notes.txt", type: "text/plain" })).toBe(false);
  });
});

describe("composePromptForSubmit", () => {
  it("allows image-only submits with a useful default prompt", () => {
    expect(composePromptForSubmit("   ", 2)).toBe("What do you see in these images?");
  });

  it("keeps empty text-only submits disabled", () => {
    expect(composePromptForSubmit("   ", 0)).toBe("");
  });

  it("uses the user's text when present", () => {
    expect(composePromptForSubmit("  review this  ", 1)).toBe("review this");
  });
});

describe("mergeSessionMessagesPreservingLocal", () => {
  it("keeps the optimistic first user message when a lazy session has no server messages yet", () => {
    const local = [{ id: "u1", role: "user" as const, content: "first turn" }];

    expect(mergeSessionMessagesPreservingLocal([], local)).toEqual(local);
  });

  it("uses server messages once they catch up", () => {
    const local = [{ id: "u1", role: "user" as const, content: "first turn" }];
    const server = [
      { id: "server-u1", role: "user" as const, content: "first turn" },
      { id: "server-a1", role: "assistant" as const, content: "reply" },
    ];

    expect(mergeSessionMessagesPreservingLocal(server, local)).toEqual(server);
  });
});
