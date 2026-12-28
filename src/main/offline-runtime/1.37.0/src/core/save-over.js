import { lastSeenEtag, recordEtag, seedEtag } from "./etag.js";
import { setSaveHeader } from "./save-core.js";

// The write behind clay.save.overwrite. It asks the host for the document's current stamp and
// force-saves with it, so the save carries a value the host will accept. If the host answers
// with no stamp at all, the save goes out unconditional, which is last write wins, which is
// what the person just asked for by name.
//
// The version this tab holds says which page it has open. The host may have no page
// at this address any more, or another one, such as after somebody moved this one to the Trash, and the stamp it answers
// with now belongs to that other page.
export async function saveOver(savePageForce, callback) {
  const held = lastSeenEtag();
  const answered = await seedEtag({ fresh: true });
  setSaveHeader("Save-Over", held);
  try {
    const result = await savePageForce(callback);
    // A refused try leaves this tab where it was: the next save must not pass as one of the page the host answered for.
    if (held && !result.ok && lastSeenEtag() === answered) recordEtag(held);
    return result;
  } finally {
    setSaveHeader("Save-Over", null);
  }
}
