import { browserId } from "./browser.js";

// White text on each of them can be read.
const COLORS = ["#b83266", "#1f6fca", "#7a4fc9", "#b3401f", "#1d7a4f", "#8a5a00", "#0f7480", "#a3339a"];

const colorOf = (id) => COLORS[[...id].reduce((sum, letter) => (sum * 31 + letter.codePointAt(0)) >>> 0, 0) % COLORS.length];

function pictureOf(name, color) {
  const [first = ""] = name.trim();
  const letter = /[\p{L}\p{N}]/u.test(first) ? first.toUpperCase() : "";
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><path fill="${color}" d="M0 0h40v40H0z"/><text x="20" y="27" text-anchor="middle" font-family="sans-serif" font-size="20" fill="#f6f7f9">${letter}</text></svg>`);
}

// Nobody's email address is known here, and somebody the host does not name has an empty name.
function personOf(id, name = "") {
  const color = colorOf(id ?? "");
  return { id, name, avatarUrl: pictureOf(name, color), color, email: null };
}

/** `claude.use("user")`: who looks at the page, and the people whose ids the page keeps. */
export function createUser(shared, mayWrite) {
  // Many pages keep one record for each person, under this id, and let nobody without one add anything.
  async function id() {
    const met = await shared.met;
    return met.id ?? (met.writable ? browserId() : null);
  }
  const isOwner = async () => (await shared.met).owner;
  const names = async () => new Map((await shared.met).people.map((person) => [person.id, person.name]));
  const own = async () => {
    const mine = await id();
    return personOf(mine, (await names()).get(mine));
  };
  async function profiles(ids) {
    const [known, mine] = [await names(), await id()];
    return Object.fromEntries([ids].flat().map((one) => [one, { ...personOf(one, known.get(one)), isMe: one === mine, guest: false, roles: null }]));
  }
  return {
    id,
    can: async (what) => what === "data.write" && mayWrite(),
    isOwner,
    canEdit: mayWrite,
    me: async () => ({ ...(await own()), isOwner: await isOwner(), canEdit: await mayWrite() }),
    name: async () => (await own()).name,
    avatarUrl: async () => (await own()).avatarUrl,
    email: async () => null,
    profiles,
    async search(text = "") {
      const found = [...(await names())].filter(([, name]) => name.toLowerCase().includes(String(text).toLowerCase()));
      return Object.values(await profiles(found.map(([one]) => one)));
    },
  };
}
