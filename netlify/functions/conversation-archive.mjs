import { callClassificationSheets } from "./lib/sheets-classification-client.mjs";
import { exportConversationArchive } from "./lib/conversation-archive-outbox.mjs";

export async function archiveConversationBatch({ env = process.env, callSheetsImpl = callClassificationSheets, ...options } = {}) {
  return exportConversationArchive({ env, callSheetsImpl, ...options });
}

export default async () => {
  const result = await archiveConversationBatch();
  console.log(JSON.stringify({ source: "conversation_archive", ...result }));
  if (result.status === "failed") throw new Error("conversation_archive_failed");
};
// Offset the archive by two minutes from classification, inbound recovery and
// human resume. They all compete for the same Apps Script lock on */5.
export const config = { schedule: "2,7,12,17,22,27,32,37,42,47,52,57 * * * *" };
