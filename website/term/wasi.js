// The part of WASI that nless calls: files in memory, clocks, arguments, output.
export class Exit extends Error { constructor(code) { super(`exit ${code}`); this.code = code; } }

const text = new TextDecoder(), bytes = new TextEncoder();
const OK = 0, BADF = 8, EXIST = 20, ISDIR = 31, NOENT = 44, NOSYS = 52, NOTDIR = 54;
const CHARS = 2, DIR = 3, FILE = 4, UNKNOWN = 0;

/** Files by absolute path; a directory is a null. A file brings the directories above it. */
export class Files {
  constructor() { this.map = new Map([['/', null]]); }
  static clean(path) { const out = []; for (const p of path.split('/')) { if (p === '..') out.pop(); else if (p && p !== '.') out.push(p); } return `/${out.join('/')}`; }
  get(path) { const f = this.map.get(Files.clean(path)); return typeof f === 'function' ? this.put(path, f()) : f; }
  put(path, data) { const file = { data: typeof data === 'string' ? bytes.encode(data) : data, at: Date.now() }; this.above(path); this.map.set(Files.clean(path), file); return file; }
  above(path) { let d = ''; for (const p of Files.clean(path).split('/').slice(1, -1)) { d += `/${p}`; this.map.set(d, null); } }
  /** What `later` promised, made elsewhere; a file that was written meanwhile stays. */
  arrived(path, data) { if (typeof this.map.get(Files.clean(path)) === 'function') this.put(path, data); }
  /** A file that is made when it is first read. */
  later(path, make) { this.map.set(Files.clean(path), make); }
  text(path) { const f = this.get(path); return f ? text.decode(f.data) : f; }
  has(path) { return this.map.has(Files.clean(path)); }
  isDir(path) { return this.map.get(Files.clean(path)) === null; }
  names(dir) { const d = Files.clean(dir); const at = d === '/' ? '/' : `${d}/`; return [...this.map.keys()].filter((k) => k !== '/' && k.startsWith(at) && !k.slice(at.length).includes('/')).map((k) => k.slice(at.length)).sort(); }
}

export function wasi({ args, env, files, stdin, ttyIn, ttyOut, write }) {
  let memory;
  const view = () => new DataView(memory.buffer);
  const raw = (at, len) => new Uint8Array(memory.buffer, at, len);
  const str = (at, len) => text.decode(raw(at, len).slice());
  const fds = [{ kind: ttyIn ? CHARS : UNKNOWN, in: stdin ?? new Uint8Array(), pos: 0 }, { kind: ttyOut ? CHARS : UNKNOWN, out: 1 }, { kind: CHARS, out: 2 }, { kind: DIR, path: '/' }];
  const full = (fd, p) => Files.clean(p.startsWith('/') ? p : `${fds[fd].path}/${p}`);
  const u64 = (at, n) => view().setBigUint64(at, BigInt(Math.max(0, Math.floor(n))), true);
  const u32 = (at, n) => view().setUint32(at, n, true);
  const strings = (list, ptrs, buf) => { for (const s of list) { const b = bytes.encode(`${s}\0`); u32(ptrs, buf); ptrs += 4; raw(buf, b.length).set(b); buf += b.length; } return OK; };
  const sizes = (list, n, len) => { u32(n, list.length); u32(len, list.reduce((a, s) => a + bytes.encode(s).length + 1, 0)); return OK; };
  const stat = (at, kind, size, ms, ino) => { raw(at, 64).fill(0); u64(at + 8, ino); view().setUint8(at + 16, kind); u64(at + 24, 1); u64(at + 32, size); for (const o of [40, 48, 56]) view().setBigUint64(at + o, BigInt(Math.floor(ms)) * 1000000n, true); return OK; };
  const inode = (path) => { let h = 7; for (const c of path) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
  const environ = Object.entries(env).map(([k, v]) => `${k}=${v}`);
  const io = (iovs, n, each) => { let total = 0; for (let i = 0; i < n; i++) { const at = view().getUint32(iovs + i * 8, true), len = view().getUint32(iovs + i * 8 + 4, true); const done = each(at, len); total += done; if (done < len) break; } return total; };
  // the monotonic clock starts late enough for "a while ago" to be a time
  const clock = (id) => BigInt(Math.floor((id === 0 ? performance.timeOrigin + performance.now() : 1e8 + performance.now()) * 1000)) * 1000n;

  const calls = {
    args_get: (p, b) => strings(args, p, b), args_sizes_get: (n, l) => sizes(args, n, l),
    environ_get: (p, b) => strings(environ, p, b), environ_sizes_get: (n, l) => sizes(environ, n, l),
    clock_time_get: (id, _, at) => { view().setBigUint64(at, clock(id), true); return OK; },
    clock_res_get: (_, at) => { view().setBigUint64(at, 1000n, true); return OK; },
    random_get: (at, len) => { for (let i = 0; i < len; i += 65536) crypto.getRandomValues(raw(at + i, Math.min(65536, len - i))); return OK; },
    sched_yield: () => OK,
    // a page cannot sleep: each wait is over at once
    poll_oneoff: (_, out, n, at) => { raw(out, 32 * n).fill(0); u32(at, n); return OK; },
    proc_exit: (code) => { throw new Exit(code); },
    fd_prestat_get: (fd, at) => { if (fd !== 3) return BADF; u32(at, 0); u32(at + 4, 1); return OK; },
    fd_prestat_dir_name: (fd, at) => { raw(at, 1)[0] = 47; return OK; },
    fd_fdstat_get: (fd, at) => { const f = fds[fd]; if (!f) return BADF; raw(at, 24).fill(0); view().setUint8(at, f.kind); const rights = f.kind === CHARS ? 0x1fffffffn & ~0x24n : 0x1fffffffn; view().setBigUint64(at + 8, rights, true); view().setBigUint64(at + 16, rights, true); return OK; },
    fd_fdstat_set_flags: () => OK,
    fd_filestat_get: (fd, at) => { const f = fds[fd]; if (!f) return BADF; return stat(at, f.kind, f.file ? f.file.data.length : 0, f.file ? f.file.at : 0, inode(f.path ?? '')); },
    fd_close: (fd) => { if (!fds[fd]) return BADF; fds[fd] = undefined; return OK; },
    fd_seek: (fd, offset, whence, at) => { const f = fds[fd]; if (!f?.file) return BADF; f.pos = Math.max(0, Number(offset) + [0, f.pos, f.file.data.length][whence]); u64(at, f.pos); return OK; },
    fd_tell: (fd, at) => { const f = fds[fd]; if (!f) return BADF; u64(at, f.pos); return OK; },
    fd_read: (fd, iovs, n, at) => { const f = fds[fd]; if (!f) return BADF; if (f.kind === DIR) return ISDIR; const from = f.file ? f.file.data : f.in; if (!from) return BADF; u32(at, io(iovs, n, (p, len) => { const part = from.subarray(f.pos, f.pos + len); raw(p, part.length).set(part); f.pos += part.length; return part.length; })); return OK; },
    fd_pread: (fd, iovs, n, offset, at) => { const f = fds[fd]; if (!f?.file) return BADF; let pos = Number(offset); u32(at, io(iovs, n, (p, len) => { const part = f.file.data.subarray(pos, pos + len); raw(p, part.length).set(part); pos += part.length; return part.length; })); return OK; },
    fd_write: (fd, iovs, n, at) => {
      const f = fds[fd]; if (!f) return BADF;
      u32(at, io(iovs, n, (p, len) => {
        const part = raw(p, len).slice();
        if (f.out) { write(f.out, part); return len; }
        if (f.append) f.pos = f.file.data.length;
        const end = f.pos + len;
        // (with room to grow: a large file is written in many small parts)
        if (end > f.file.data.length) {
          if (end > (f.file.room?.length ?? 0) || f.file.data.buffer !== f.file.room.buffer) { f.file.room = new Uint8Array(end * 2); f.file.room.set(f.file.data); }
          f.file.data = f.file.room.subarray(0, end);
        }
        f.file.data.set(part, f.pos); f.file.at = Date.now(); f.pos = end; return len;
      }));
      return OK;
    },
    fd_readdir: (fd, buf, len, cookie, used) => {
      const f = fds[fd]; if (!f || f.kind !== DIR) return NOTDIR;
      let at = 0; const list = files.names(f.path);
      for (let i = Number(cookie); i < list.length && at < len; i++) {
        const name = bytes.encode(list[i]), entry = new Uint8Array(24 + name.length), v = new DataView(entry.buffer);
        v.setBigUint64(0, BigInt(i + 1), true); v.setBigUint64(8, BigInt(inode(list[i])), true); v.setUint32(16, name.length, true); v.setUint8(20, files.isDir(`${f.path}/${list[i]}`) ? DIR : FILE); entry.set(name, 24);
        const part = entry.subarray(0, len - at); raw(buf + at, part.length).set(part); at += part.length;
      }
      u32(used, at); return OK;
    },
    path_open: (dir, _, p, plen, oflags, rights, __, flags, at) => {
      const path = full(dir, str(p, plen)), create = oflags & 1, trunc = oflags & 8;
      if (files.isDir(path)) { fds.push({ kind: DIR, path }); u32(at, fds.length - 1); return OK; }
      // the terminal itself, which nless writes to when it copies
      if (path === '/dev/tty' && !(rights & 2n)) { fds.push({ kind: CHARS, out: 'tty' }); u32(at, fds.length - 1); return OK; }
      if (oflags & 2) return files.has(path) ? NOTDIR : NOENT;
      if (files.has(path) && create && oflags & 4) return EXIST;
      if (!files.has(path)) { if (!create || path.startsWith('/dev/')) return NOENT; files.put(path, ''); }
      const file = files.get(path);
      if (trunc) file.data = new Uint8Array();
      fds.push({ kind: FILE, path, file, pos: 0, append: flags & 1 }); u32(at, fds.length - 1); return OK;
    },
    path_filestat_get: (dir, _, p, plen, at) => { const path = full(dir, str(p, plen)); if (!files.has(path)) return NOENT; if (files.isDir(path)) return stat(at, DIR, 0, 0, inode(path)); const f = files.get(path); return stat(at, FILE, f.data.length, f.at, inode(path)); },
    path_create_directory: (dir, p, plen) => { const path = full(dir, str(p, plen)); if (files.has(path)) return EXIST; files.map.set(path, null); return OK; },
    path_unlink_file: (dir, p, plen) => (files.map.delete(full(dir, str(p, plen))) ? OK : NOENT),
    path_remove_directory: (dir, p, plen) => (files.map.delete(full(dir, str(p, plen))) ? OK : NOENT),
    path_rename: (a, p, plen, b, q, qlen) => { const from = full(a, str(p, plen)); if (!files.has(from)) return NOENT; const f = files.get(from); files.map.delete(from); files.map.set(full(b, str(q, qlen)), f); return OK; },
  };
  // what is not here says so, and std turns it into an error nless can report
  return { imports: new Proxy(calls, { get: (all, name) => all[name] ?? (() => NOSYS), has: () => true }), use: (instance) => { memory = instance.exports.memory; } };
}
