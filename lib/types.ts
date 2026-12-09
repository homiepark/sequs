export type TrainerId = "t1" | "t2" | "t3" | "t4";

export interface Trainer {
  id: TrainerId;
  name: string;
  hex: string;
}

export interface MemberMemoEntry {
  id: string;
  date: string; // YYYY-MM-DD (작성 대상 날짜)
  text: string;
  createdAt: string; // ISO timestamp
}

export interface Member {
  id: string;
  name: string;
  phone: string;
  tid: TrainerId;
  tids?: TrainerId[];
  memo?: string;
  memoLog?: MemberMemoEntry[];
  countSessions?: boolean; // 세션 회차/회원권 관리 대상 (opt-in)
  sessionStart?: number; // (레거시 폴백) 앱 도입 전 누적 회차
  sessionAnchor?: { date: string; time: string; number: number }; // "이 수업 = N회차" 기준 (누적)
  packageAnchor?: { date: string; time: string; index: number; size: number }; // "이 수업 = size회권 중 index번째" (누적과 독립)
  vip?: boolean; // 수동 VIP 지정 (누적 100회↑ 는 자동)
}

export function memberTrainers(m: Member): TrainerId[] {
  if (m.tids && m.tids.length) return m.tids;
  return m.tid ? [m.tid] : [];
}

export function memberHasTrainer(m: Member, tid: TrainerId): boolean {
  return memberTrainers(m).includes(tid);
}

export interface Session {
  id: string;
  date: string;
  time: string;
  tid: TrainerId;
  mid: string | null;
  customName?: string | null;
  isFixed?: boolean;
  fixedId?: string;
  isTentative?: boolean;
  isFree?: boolean;
  freeReason?: string;
}

export interface FixedSchedule {
  id: string;
  tid: TrainerId;
  mid: string | null;
  customName?: string | null;
  dayOfWeek: number;
  time: string;
  startDate?: string | null;
  endDate?: string | null;
  skippedDates?: string[];
}

export interface FixedBlock {
  id: string;
  tid: TrainerId | "all";
  dayOfWeek: number;
  times: string[];
  label?: string;
  startDate?: string | null;
  endDate?: string | null;
  skippedDates?: string[];
}

export type AttStatus = "present" | "absent" | "precancel" | "daycancel";

export interface CancelHistoryEntry {
  id: string;
  date: string;
  time: string;
  tid: TrainerId;
  mid: string | null;
  memName: string;
  type: "precancel" | "daycancel";
  cancelledAt: string;
}

export interface DB {
  members: Member[];
  sessions: Session[];
  fixedSchedules: FixedSchedule[];
  fixedBlocks?: FixedBlock[];
  att: Record<string, AttStatus>;
  blocks: Record<string, boolean>;
  blockReasons?: Record<string, string>;
  cancelHistory: CancelHistoryEntry[];
  memos?: Record<string, string>;
  sessionMemos?: Record<string, string>;
  monthlyExtras?: Record<string, { volansCount?: number }>;
}

export interface SalaryConfig {
  sessionPrice: number;
  laborIncome: number;
  insurance: number;
  retirement: number;
  volansPrice: number;
  deductWithholding: boolean;
  withholdingRate?: number;
  serverFee?: number; // 세금계산과 무관하게 총급여에 가산되는 고정 항목
}

export const SALARY_CONFIGS: Partial<Record<TrainerId, SalaryConfig>> = {
  t2: {
    sessionPrice: 55000,
    laborIncome: 1204000,
    insurance: 61000,
    retirement: 120400,
    volansPrice: 18000,
    deductWithholding: false,
    serverFee: 14000,
  },
  t3: {
    sessionPrice: 55000,
    laborIncome: 1204000,
    insurance: 61000,
    retirement: 120400,
    volansPrice: 18000,
    deductWithholding: true,
  },
  t4: {
    sessionPrice: 55000,
    laborIncome: 1204000,
    insurance: 87530,
    retirement: 120400,
    volansPrice: 18000,
    deductWithholding: true,
  },
};

export const SALARY_EXCLUDED: Partial<Record<TrainerId, string>> = {
  t1: "대표 (수업료 정산 제외)",
};

export function sessionSlotKey(ds: string, tid: TrainerId, time: string): string {
  return `${ds}_${tid}_${time}`;
}

export const TRAINERS: Trainer[] = [
  { id: "t1", name: "이성훈", hex: "#ff6b35" },
  { id: "t2", name: "최서윤", hex: "#3ecfff" },
  { id: "t3", name: "박빛나", hex: "#b07fff" },
  { id: "t4", name: "최상민", hex: "#ff4fad" },
];

export const DAYS_SHORT = ["월", "화", "수", "목", "금", "토"] as const;
export const DAYS_FULL = ["월요일", "화요일", "수요일", "목요일", "금요일", "토요일"] as const;
export const HOURS = Array.from({ length: 14 }, (_, i) => `${String(i + 8).padStart(2, "0")}:00`);

export function formatHourLabel(h: string): string {
  const hh = parseInt(h.slice(0, 2));
  const display = hh > 12 ? hh - 12 : hh;
  return `${display}시`;
}
export const AVATAR_COLORS = ["#e8ff47", "#ff6b35", "#3ecfff", "#ff4fad", "#23d160", "#ffd700", "#b07fff", "#f87171"];

export function emptyDB(): DB {
  return {
    members: [
      { id: "m1", name: "이아주현", phone: "", tid: "t1" },
      { id: "m2", name: "홍미경", phone: "", tid: "t2" },
      { id: "m3", name: "박현희", phone: "", tid: "t3" },
      { id: "m4", name: "한양원", phone: "", tid: "t4" },
      { id: "m5", name: "이원명", phone: "", tid: "t1" },
      { id: "m6", name: "김효경", phone: "", tid: "t2" },
    ],
    sessions: [],
    fixedSchedules: [],
    fixedBlocks: [],
    att: {},
    blocks: {},
    blockReasons: {},
    cancelHistory: [],
    memos: {},
    sessionMemos: {},
    monthlyExtras: {},
  };
}

function arrFromMaybeMap<T>(v: unknown): T[] {
  if (Array.isArray(v)) return v as T[];
  if (v && typeof v === "object") return Object.values(v as Record<string, T>);
  return [];
}

export function normalizeDB(raw: unknown): DB {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const rawMembers = arrFromMaybeMap<Member>(r.members);
  const members = rawMembers.map((m) => ({
    ...m,
    tids: m.tids && Array.isArray(m.tids) && m.tids.length ? m.tids : m.tid ? [m.tid] : [],
    memoLog: Array.isArray(m.memoLog)
      ? (m.memoLog as MemberMemoEntry[]).filter(
          (e) => e && typeof e.id === "string" && typeof e.date === "string" && typeof e.text === "string"
        )
      : [],
  }));
  return {
    members,
    sessions: arrFromMaybeMap<Session>(r.sessions),
    fixedSchedules: arrFromMaybeMap<FixedSchedule>(r.fixedSchedules),
    fixedBlocks: arrFromMaybeMap<FixedBlock>(r.fixedBlocks),
    att: r.att && typeof r.att === "object" ? (r.att as Record<string, AttStatus>) : {},
    blocks: r.blocks && typeof r.blocks === "object" ? (r.blocks as Record<string, boolean>) : {},
    blockReasons:
      r.blockReasons && typeof r.blockReasons === "object"
        ? (r.blockReasons as Record<string, string>)
        : {},
    cancelHistory: arrFromMaybeMap<CancelHistoryEntry>(r.cancelHistory),
    memos: r.memos && typeof r.memos === "object" ? (r.memos as Record<string, string>) : {},
    sessionMemos:
      r.sessionMemos && typeof r.sessionMemos === "object"
        ? (r.sessionMemos as Record<string, string>)
        : {},
    monthlyExtras:
      r.monthlyExtras && typeof r.monthlyExtras === "object"
        ? (r.monthlyExtras as Record<string, { volansCount?: number }>)
        : {},
  };
}

export function isSlotBlocked(db: DB, ds: string, tid: TrainerId, time: string): boolean {
  if (db.blocks[`${ds}_${tid}_${time}`]) return true;
  if (!db.fixedBlocks || !db.fixedBlocks.length) return false;
  const dow = new Date(ds + "T00:00:00").getDay();
  const dowA = dow === 0 ? 7 : dow;
  return db.fixedBlocks.some((fb) => {
    if (fb.dayOfWeek !== dowA) return false;
    if (fb.startDate && ds < fb.startDate) return false;
    if (fb.endDate && ds > fb.endDate) return false;
    if (fb.tid !== "all" && fb.tid !== tid) return false;
    if (fb.skippedDates && fb.skippedDates.includes(ds)) return false;
    return fb.times.includes(time);
  });
}

export function unblockSlot(d: DB, ds: string, tid: TrainerId, time: string): void {
  const key = sessionSlotKey(ds, tid, time);
  delete d.blocks[key];
  if (d.blockReasons) delete d.blockReasons[key];
  const dow = new Date(ds + "T00:00:00").getDay();
  const dowA = dow === 0 ? 7 : dow;
  d.fixedBlocks = (d.fixedBlocks || []).map((fb) => {
    if (fb.dayOfWeek !== dowA) return fb;
    if (fb.tid !== "all" && fb.tid !== tid) return fb;
    if (!fb.times.includes(time)) return fb;
    if (fb.startDate && ds < fb.startDate) return fb;
    if (fb.endDate && ds > fb.endDate) return fb;
    const skipped = fb.skippedDates || [];
    if (skipped.includes(ds)) return fb;
    return { ...fb, skippedDates: [...skipped, ds] };
  });
}

export function getTrainer(id: string): Trainer | undefined {
  return TRAINERS.find((t) => t.id === id);
}

export function getMember(db: DB, id: string | null | undefined): Member | undefined {
  if (!id) return undefined;
  return db.members.find((m) => m.id === id);
}

export function recentMemberMemoLog(m: Member | null | undefined, n: number = 3): MemberMemoEntry[] {
  if (!m || !m.memoLog || !m.memoLog.length) return [];
  return [...m.memoLog]
    .sort((a, b) => {
      if (a.date !== b.date) return a.date < b.date ? 1 : -1;
      return a.createdAt < b.createdAt ? 1 : -1;
    })
    .slice(0, n);
}

export function getSessionsForDate(db: DB, ds: string): Session[] {
  const rawReal = db.sessions.filter((s) => s.date === ds);
  // Dedupe real sessions by (tid, time). Multi-client race (two tabs/devices
  // pushing within milliseconds) can create two sessions at the same slot with
  // different ids; path-level update() lets both land, and the duplicate stays
  // hidden (only one card renders) while still bumping회차 counts. Keep only
  // the latest id per slot so both display and count match reality.
  const bySlot = new Map<string, Session>();
  for (const s of rawReal) {
    const key = s.tid + "_" + s.time;
    const prev = bySlot.get(key);
    if (!prev || s.id > prev.id) bySlot.set(key, s);
  }
  const real = Array.from(bySlot.values());
  const dow = new Date(ds + "T00:00:00").getDay();
  const dowA = dow === 0 ? 7 : dow;
  const overridden = new Set(real.map((s) => s.tid + "_" + s.time));
  const fixed: Session[] = (db.fixedSchedules || [])
    .filter((f) => {
      if (f.dayOfWeek !== dowA) return false;
      if (f.startDate && ds < f.startDate) return false;
      if (f.endDate && ds > f.endDate) return false;
      if (f.skippedDates && f.skippedDates.includes(ds)) return false;
      return true;
    })
    .map((f) => ({
      id: "fx_" + f.id + "_" + ds,
      date: ds,
      time: f.time,
      tid: f.tid,
      mid: f.mid,
      customName: f.customName,
      isFixed: true,
      fixedId: f.id,
    }))
    .filter((f) => !overridden.has(f.tid + "_" + f.time));
  return [...real, ...fixed];
}

// 회원의 유료 진행분(사캔·당캔·결석·무료 제외) 세션을 시간순으로 반환.
function countedSessionsOf(
  db: DB,
  member: Member,
  maxDate: string
): { key: string; date: string; time: string }[] {
  const dates = new Set<string>();
  db.sessions
    .filter((s) => s.mid === member.id && s.date <= maxDate)
    .forEach((s) => dates.add(s.date));
  (db.fixedSchedules || [])
    .filter((f) => f.mid === member.id)
    .forEach((f) => {
      const start = f.startDate || "2020-01-01";
      const end = f.endDate && f.endDate < maxDate ? f.endDate : maxDate;
      const s = new Date(start + "T00:00:00");
      const e = new Date(end + "T00:00:00");
      for (let x = new Date(s); x <= e; x.setDate(x.getDate() + 1)) {
        const dow = x.getDay() === 0 ? 7 : x.getDay();
        if (dow !== f.dayOfWeek) continue;
        const ds = fmtDateToISO(x);
        if (f.skippedDates?.includes(ds)) continue;
        dates.add(ds);
      }
    });
  const list: { key: string; date: string; time: string }[] = [];
  for (const ds of Array.from(dates).sort()) {
    const daySess = getSessionsForDate(db, ds)
      .filter((s) => s.mid === member.id)
      .sort((a, b) => a.time.localeCompare(b.time));
    // Phantom guard: 과거 "이번만 수정" 이 skippedDates 를 안 남겼던 데이터가 있을 때
    // 같은 회원이 같은 날에 real + fixed-생성 세션을 모두 가지면 fixed 는 유령이므로 제외.
    // (real 세션은 "이번만 수정" 으로 옮겨진 결과, fixed 는 원래 자리에 남은 유령)
    const hasRealForMember = daySess.some((s) => !s.isFixed);
    for (const s of daySess) {
      const st = db.att[`${ds}_${s.id}`];
      if (st === "precancel" || st === "daycancel" || st === "absent") continue;
      if (s.isFree) continue;
      if (s.isFixed && hasRealForMember) continue;
      list.push({ key: `${ds}_${s.id}`, date: ds, time: s.time });
    }
  }
  return list;
}

// 회차 번호의 기준 오프셋. 앵커(이 수업 = N회차)가 있으면 그걸 기준으로,
// 없으면 레거시 sessionStart 를 기준으로.
// 중요: 앵커가 maxDate 뒤에 있어서 현재 truncated list 에 없을 경우,
// 전체 list 기준으로 앵커 위치를 다시 계산한다. 그렇지 않으면 주 뷰가
// 바뀔 때마다 base 가 달라져 회차가 "항상 마지막 = anchor-1" 로 수렴하는
// 버그가 생긴다.
function baseOffsetOf(
  db: DB,
  member: Member,
  list: { date: string; time: string }[]
): number {
  const a = member.sessionAnchor;
  if (a) {
    const k = list.findIndex((x) => x.date === a.date && x.time === a.time);
    if (k >= 0) return a.number - (k + 1);
    // Anchor 는 maxDate 범위 밖 → 전체 list 에서 위치 재계산 (주 뷰 불변성 보장)
    const fullList = countedSessionsOf(db, member, a.date);
    const kFull = fullList.findIndex((x) => x.date === a.date && x.time === a.time);
    if (kFull >= 0) return a.number - (kFull + 1);
    const kApprox = fullList.filter(
      (x) => x.date < a.date || (x.date === a.date && x.time < a.time)
    ).length;
    return a.number - (kApprox + 1);
  }
  return member.sessionStart || 0;
}

export interface PkgPos {
  index: number;
  size: number;
  isLast: boolean;
  isOver: boolean;
}

// 앵커(특정 수업)의 counted-list 내 위치를 찾는다. 없으면 그 날짜/시간 이전 개수로.
function anchorIndex(
  list: { date: string; time: string }[],
  a: { date: string; time: string }
): number {
  const k = list.findIndex((x) => x.date === a.date && x.time === a.time);
  if (k >= 0) return k;
  return list.filter((x) => x.date < a.date || (x.date === a.date && x.time < a.time)).length;
}

// 키 `${date}_${sess.id}` → 회차 번호. 누적 기준(anchor/sessionStart)이 있어야 계산.
export function memberSessionOrdinals(
  db: DB,
  member: Member,
  maxDate: string
): Record<string, number> {
  if (!member.sessionAnchor && !member.sessionStart) return {};
  const list = countedSessionsOf(db, member, maxDate);
  const base = baseOffsetOf(db, member, list);
  const out: Record<string, number> = {};
  list.forEach((x, i) => {
    out[x.key] = base + i + 1;
  });
  return out;
}

// 키 → 현재 회원권 내 위치. packageAnchor("이 수업 = size회권 중 index번째") 기준.
// 누적 회차와 완전히 독립 — 누적을 몰라도 회원권 진행만 추적 가능.
export function memberPackagePositions(
  db: DB,
  member: Member,
  maxDate: string
): Record<string, PkgPos> {
  const a = member.packageAnchor;
  if (!a) return {};
  const list = countedSessionsOf(db, member, maxDate);
  const k = anchorIndex(list, a);
  const out: Record<string, PkgPos> = {};
  list.forEach((x, i) => {
    const index = a.index + (i - k);
    if (index < 1) return; // 지난 권은 표시 안 함
    out[x.key] = { index, size: a.size, isLast: index === a.size, isOver: index > a.size };
  });
  return out;
}

export const VIP_THRESHOLD = 100;

export interface ScheduleMeta {
  ordinals: Record<string, number>; // key → 회차 (회차 추적 회원만)
  packages: Record<string, PkgPos>; // key → 회원권 위치 (packageAnchor 회원만)
  members: Record<string, { total?: number; vip: boolean; pkg?: PkgPos }>; // mid → 오늘까지 상태
}

// countSessions 회원 전체의 회차/회원권/VIP 를 한 번에 계산.
export function computeScheduleMeta(db: DB, maxDate: string, today: string): ScheduleMeta {
  const ordinals: Record<string, number> = {};
  const packages: Record<string, PkgPos> = {};
  const members: Record<string, { total?: number; vip: boolean; pkg?: PkgPos }> = {};
  for (const m of db.members) {
    if (!m.countSessions) continue;
    const list = countedSessionsOf(db, m, maxDate);
    const trackOrd = !!(m.sessionAnchor || m.sessionStart);
    const base = baseOffsetOf(db, m, list);
    const pkgA = m.packageAnchor;
    const pkgK = pkgA ? anchorIndex(list, pkgA) : 0;
    let total: number | undefined = trackOrd ? 0 : undefined;
    let lastPkg: PkgPos | undefined;
    list.forEach((x, i) => {
      if (trackOrd) {
        const ord = base + i + 1;
        ordinals[x.key] = ord;
        if (x.date <= today) total = ord;
      }
      if (pkgA) {
        const index = pkgA.index + (i - pkgK);
        if (index >= 1) {
          const p: PkgPos = {
            index,
            size: pkgA.size,
            isLast: index === pkgA.size,
            isOver: index > pkgA.size,
          };
          packages[x.key] = p;
          if (x.date <= today) lastPkg = p;
        }
      }
    });
    const autoVip = trackOrd && (total ?? 0) >= VIP_THRESHOLD;
    members[m.id] = { total, vip: !!m.vip || autoVip, pkg: lastPkg };
  }
  return { ordinals, packages, members };
}

export function getAttStatus(db: DB, sess: Session): AttStatus | "auto" {
  const k = `${sess.date}_${sess.id}`;
  const v = db.att[k];
  if (v) return v;
  return "auto";
}

export function isCountedAsPresent(db: DB, sess: Session): boolean {
  const v = getAttStatus(db, sess);
  return v === "present" || v === "auto";
}

export function fmtDateToISO(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function weekDates(offset: number): Date[] {
  const n = new Date();
  const d = n.getDay();
  const m = new Date(n);
  m.setDate(n.getDate() - (d === 0 ? 6 : d - 1) + offset * 7);
  return Array.from({ length: 6 }, (_, i) => {
    const x = new Date(m);
    x.setDate(m.getDate() + i);
    return x;
  });
}

export function fmtKo(ds: string): string {
  const d = new Date(ds + "T00:00:00");
  const dn = ["일", "월", "화", "수", "목", "금", "토"];
  return `${d.getMonth() + 1}월 ${d.getDate()}일 (${dn[d.getDay()]})`;
}
