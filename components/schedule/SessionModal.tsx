"use client";
import { useEffect, useMemo, useState } from "react";
import { useStore } from "@/lib/store";
import {
  TRAINERS,
  fmtDateToISO,
  fmtKo,
  getMember,
  getSessionsForDate,
  memberPackagePositions,
  memberSessionOrdinals,
  recentMemberMemoLog,
  type Session,
  type TrainerId,
} from "@/lib/types";
import { Modal } from "../ui/Modal";
import { MemberAutocomplete, type MemberSelection } from "./MemberAutocomplete";
import { FixedConflictModal, type Conflict } from "./FixedConflictModal";

const FREE_REASON_PRESETS = ["체험", "보상/사과", "이벤트"];

export function SessionModal({
  date,
  time,
  tid: initTid,
  existing,
  onClose,
}: {
  date: string;
  time: string;
  tid: TrainerId;
  existing: Session | null;
  onClose: () => void;
}) {
  const { db, mutate } = useStore();
  const [tid, setTid] = useState<TrainerId>(initTid);
  const [sel, setSel] = useState<MemberSelection>({
    mid: existing?.mid || null,
    customName: existing?.customName || null,
  });
  const [isHalf, setIsHalf] = useState<boolean>(
    !!(existing && existing.time && existing.time.endsWith(":30"))
  );

  const [isFixed, setIsFixed] = useState(false);
  const [fixedStart, setFixedStart] = useState(date);
  const [fixedEnd, setFixedEnd] = useState("");
  const [noEnd, setNoEnd] = useState(false);
  const [isTentative, setIsTentative] = useState<boolean>(!!existing?.isTentative);
  const [isFree, setIsFree] = useState<boolean>(!!existing?.isFree);
  const [freeReason, setFreeReason] = useState<string>(existing?.freeReason || "");
  const [conflicts, setConflicts] = useState<Conflict[] | null>(null);
  const initMember = getMember(db, existing?.mid);
  const [countSessions, setCountSessions] = useState<boolean>(!!initMember?.countSessions);
  const [anchorNum, setAnchorNum] = useState<string>("");
  const [pkgSize, setPkgSize] = useState<number>(initMember?.packageAnchor?.size ?? 0);
  const [pkgIndex, setPkgIndex] = useState<string>("");
  const [vip, setVip] = useState<boolean>(!!initMember?.vip);

  // 선택된 등록 회원이 바뀌면 그 회원의 회차/회원권/VIP 설정을 불러온다.
  // "이 수업" 값은 이 세션의 현재 회차/권 위치로 프리필 (없으면 비움).
  useEffect(() => {
    const m = sel.mid ? db.members.find((x) => x.id === sel.mid) : null;
    setCountSessions(!!m?.countSessions);
    setVip(!!m?.vip);
    setPkgSize(m?.packageAnchor?.size ?? 0);
    let ord: number | undefined;
    let pidx: number | undefined;
    if (m && existing) {
      ord = memberSessionOrdinals(db, m, date)[`${date}_${existing.id}`];
      pidx = memberPackagePositions(db, m, date)[`${date}_${existing.id}`]?.index;
    }
    setAnchorNum(ord != null ? String(ord) : "");
    setPkgIndex(pidx != null ? String(pidx) : "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel.mid]);

  const preview = useMemo(() => {
    if (!isFixed || !fixedStart) return "";
    const dayNames = ["일", "월", "화", "수", "목", "금", "토"];
    const dow = dayNames[new Date(fixedStart + "T00:00:00").getDay()];
    const t = time;
    let msg = `매주 ${dow}요일 ${t}`;
    if (!noEnd && fixedEnd) {
      const sd = new Date(fixedStart + "T00:00:00");
      const ed = new Date(fixedEnd + "T00:00:00");
      const weeks = Math.round((ed.getTime() - sd.getTime()) / 604800000) + 1;
      msg += ` · ${fixedStart.slice(5).replace("-", "/")} ~ ${fixedEnd
        .slice(5)
        .replace("-", "/")} (약 ${weeks}주)`;
    } else if (noEnd) {
      msg += " · 종료일 없이 계속";
    }
    return "📌 " + msg;
  }, [isFixed, fixedStart, fixedEnd, noEnd, time]);

  function registerNew(name: string): string {
    const newId = "m" + Date.now();
    mutate("새 회원 등록", (d) => {
      d.members.push({
        id: newId,
        name,
        phone: "",
        tid,
        tids: [tid],
      });
    });
    return newId;
  }

  const baseTime = time.replace(":30", ":00");
  const actualTime = isHalf ? baseTime.replace(":00", ":30") : baseTime;
  const cname = sel.customName;
  const memId = sel.mid;

  function proceedFixedSave(overwriteExisting: boolean) {
    const sd = new Date(fixedStart + "T00:00:00");
    const dow = sd.getDay() === 0 ? 7 : sd.getDay();
    const fid = "f" + Date.now();
    mutate("고정수업 등록", (d) => {
      if (overwriteExisting) {
        const endISO = noEnd ? null : fixedEnd;
        // Remove real session overrides at this tid+actualTime within range
        d.sessions = d.sessions.filter((s) => {
          if (s.tid !== tid) return true;
          if (s.time !== actualTime) return true;
          if (s.date < fixedStart) return true;
          if (endISO && s.date > endISO) return true;
          const sdow = new Date(s.date + "T00:00:00").getDay();
          const sdowA = sdow === 0 ? 7 : sdow;
          if (sdowA !== dow) return true;
          return false;
        });
        // Also end existing fixedSchedules covering this weekday+time
        d.fixedSchedules = d.fixedSchedules.map((f) => {
          if (f.tid !== tid) return f;
          if (f.time !== actualTime) return f;
          if (f.dayOfWeek !== dow) return f;
          // Mark end the day before new fixed starts so historical stays
          const newEnd = prevDay(fixedStart);
          if (!f.startDate || newEnd >= f.startDate) {
            if (!f.endDate || newEnd < f.endDate) {
              return { ...f, endDate: newEnd };
            }
          }
          return f;
        });
      }
      d.fixedSchedules.push({
        id: fid,
        tid,
        mid: memId,
        customName: cname,
        dayOfWeek: dow,
        time: actualTime,
        startDate: fixedStart,
        endDate: noEnd ? null : fixedEnd,
      });
    });
    onClose();
  }

  function save() {
    if (!sel.mid && !sel.customName) {
      return alert("회원을 선택하거나 이름을 입력해주세요");
    }

    // 등록 회원이면 세션 회차/회원권/VIP 설정(회원 단위)도 함께 반영
    if (sel.mid && (countSessions || !!getMember(db, sel.mid)?.countSessions)) {
      const N = parseInt(anchorNum);
      const P = parseInt(pkgIndex);
      mutate("세션 회차/회원권 설정", (d) => {
        const t = d.members.find((x) => x.id === sel.mid);
        if (!t) return;
        t.countSessions = countSessions;
        if (countSessions) {
          if (!isNaN(N)) t.sessionAnchor = { date, time: actualTime, number: N };
          if (pkgSize > 0 && !isNaN(P)) {
            t.packageAnchor = { date, time: actualTime, index: P, size: pkgSize };
          } else if (pkgSize === 0) {
            t.packageAnchor = undefined;
          }
          t.vip = vip;
        }
      });
    }

    if (isFixed && !existing) {
      if (!noEnd && !fixedEnd) return alert("종료일을 선택해주세요");
      // Conflict detection
      const found = findConflicts({
        db,
        tid,
        time: actualTime,
        startISO: fixedStart,
        endISO: noEnd ? null : fixedEnd,
      });
      if (found.length > 0) {
        setConflicts(found);
        return;
      }
      proceedFixedSave(false);
      return;
    }

    const reasonOut = isFree && freeReason.trim() ? freeReason.trim() : undefined;

    if (existing && existing.isFixed) {
      mutate("이번만 수정", (d) => {
        const baseOrig = existing.time.replace(":30", ":00");
        d.sessions = d.sessions.filter(
          (s) =>
            !(
              s.date === date &&
              (s.time === baseOrig || s.time === baseOrig.replace(":00", ":30")) &&
              s.tid === tid
            )
        );
        d.sessions.push({
          id: "s" + Date.now(),
          date,
          time: actualTime,
          tid,
          mid: memId,
          customName: cname,
          isTentative: isTentative || undefined,
          isFree: isFree || undefined,
          freeReason: reasonOut,
        });
        delete d.att[`${date}_${existing.id}`];
        // 이 날짜의 원래 고정 수업이 유령 카드로 또 나타나지 않도록 skippedDates 추가
        // (없으면 count 로직에서 real + fixed 둘 다 집계되어 회차가 +1 밀림)
        if (existing.fixedId) {
          const f = d.fixedSchedules.find((x) => x.id === existing.fixedId);
          if (f && !(f.skippedDates || []).includes(date)) {
            f.skippedDates = [...(f.skippedDates || []), date];
          }
        }
      });
    } else if (existing) {
      mutate("수업 수정", (d) => {
        d.sessions = d.sessions.filter((s) => s.id !== existing.id);
        d.sessions.push({
          id: "s" + Date.now(),
          date,
          time: actualTime,
          tid,
          mid: memId,
          customName: cname,
          isTentative: isTentative || undefined,
          isFree: isFree || undefined,
          freeReason: reasonOut,
        });
      });
    } else {
      mutate(isTentative ? "가예약 등록" : isFree ? "무료 수업 등록" : "수업 예약", (d) => {
        d.sessions = d.sessions.filter(
          (s) => !(s.date === date && s.time === actualTime && s.tid === tid)
        );
        d.sessions.push({
          id: "s" + Date.now(),
          date,
          time: actualTime,
          tid,
          mid: memId,
          customName: cname,
          isTentative: isTentative || undefined,
          isFree: isFree || undefined,
          freeReason: reasonOut,
        });
      });
    }
    onClose();
  }

  return (
    <Modal title={existing ? "수업 수정" : "수업 예약"} onClose={onClose}>
      <Field label="날짜 · 시간">
        <div className="flex items-center gap-2.5">
          <input
            readOnly
            value={`${date}  ${time}`}
            className="opacity-60 flex-1 bg-sf2 border border-bd text-tx px-2.5 py-2 rounded-lg text-[0.84rem]"
          />
          <label className="flex items-center gap-1.5 cursor-pointer bg-sf2 border border-bd rounded-lg px-2.5 py-2 flex-shrink-0">
            <input
              type="checkbox"
              checked={isHalf}
              onChange={(e) => setIsHalf(e.target.checked)}
              className="w-[15px] h-[15px] cursor-pointer"
            />
            <span className="text-[0.82rem] font-bold">30분 시작</span>
          </label>
        </div>
      </Field>

      <Field label="트레이너">
        <select
          value={tid}
          onChange={(e) => setTid(e.target.value as TrainerId)}
          className="w-full bg-sf2 border border-bd text-tx px-2.5 py-2 rounded-lg text-[0.84rem]"
        >
          {TRAINERS.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </Field>

      <Field label="회원">
        <MemberAutocomplete
          db={db}
          tid={tid}
          initialMid={sel.mid}
          initialCustomName={sel.customName}
          onChange={setSel}
          onRegisterNew={registerNew}
          preferOneOff={isFree}
        />
      </Field>

      {(() => {
        const mem = getMember(db, sel.mid);
        const profileMemo = mem?.memo?.trim();
        const logs = recentMemberMemoLog(mem, 3);
        if (!profileMemo && !logs.length) return null;
        return (
          <div className="mb-3 flex flex-col gap-1.5">
            {profileMemo && (
              <div className="px-2.5 py-2 rounded-lg bg-[rgba(232,255,71,0.08)] border border-acc/30">
                <div className="text-[0.66rem] text-mu font-semibold mb-0.5">💬 회원 특이사항</div>
                <div className="text-[0.8rem] text-tx whitespace-pre-wrap leading-snug">{profileMemo}</div>
              </div>
            )}
            {logs.length > 0 && (
              <div className="px-2.5 py-2 rounded-lg bg-sf2 border border-bd">
                <div className="text-[0.66rem] text-mu font-semibold mb-1">📋 최근 회원 이슈</div>
                <div className="flex flex-col gap-1">
                  {logs.map((e) => (
                    <div key={e.id} className="text-[0.78rem] text-tx leading-snug">
                      <span className="text-acc font-bold mr-1">{fmtKo(e.date)}</span>
                      <span className="whitespace-pre-wrap">{e.text}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {sel.mid && (
        <div className="mb-2 px-1">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={countSessions}
              onChange={(e) => setCountSessions(e.target.checked)}
              className="w-[15px] h-[15px] cursor-pointer"
            />
            <span className="text-[0.82rem]">
              🔢 세션 회차 카운트
              <span className="text-[0.72rem] text-mu ml-1">(캔슬/무료 제외)</span>
            </span>
          </label>
          {countSessions && (
            <div className="mt-2 ml-[22px] flex flex-col gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <label className="text-[0.74rem] text-mu w-12">이 수업</label>
                <input
                  type="number"
                  min={0}
                  value={anchorNum}
                  onChange={(e) => setAnchorNum(e.target.value)}
                  placeholder="예: 13"
                  className="w-16 bg-sf2 border border-bd text-tx px-2 py-1 rounded text-[0.84rem] text-center"
                />
                <span className="text-[0.74rem] text-mu">회차 <span className="opacity-70">(모르면 비워두기)</span></span>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <label className="text-[0.74rem] text-mu w-12">회원권</label>
                <select
                  value={pkgSize}
                  onChange={(e) => setPkgSize(parseInt(e.target.value))}
                  className="bg-sf2 border border-bd text-tx px-2 py-1 rounded text-[0.82rem]"
                >
                  <option value={0}>없음</option>
                  <option value={10}>10회권</option>
                  <option value={20}>20회권</option>
                </select>
                {pkgSize > 0 && (
                  <>
                    <span className="text-[0.74rem] text-mu">이번 권</span>
                    <input
                      type="number"
                      min={1}
                      value={pkgIndex}
                      onChange={(e) => setPkgIndex(e.target.value)}
                      placeholder="예: 4"
                      className="w-14 bg-sf2 border border-bd text-tx px-2 py-1 rounded text-[0.84rem] text-center"
                    />
                    <span className="text-[0.74rem] text-mu">/{pkgSize}</span>
                  </>
                )}
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={vip}
                  onChange={(e) => setVip(e.target.checked)}
                  className="w-[15px] h-[15px] cursor-pointer"
                />
                <span className="text-[0.78rem]">
                  ⭐ VIP <span className="text-[0.7rem] text-mu">(수동 · 누적 100회↑ 자동)</span>
                </span>
              </label>
              <div className="text-[0.68rem] text-mu">
                💡 회차·회원권은 이 수업 기준으로 앞뒤 자동 계산. 누적을 몰라도 회원권만 넣어도 돼요.
              </div>
            </div>
          )}
        </div>
      )}

      {!isFixed && (
        <label className="flex items-center gap-2 mb-2 px-1 cursor-pointer">
          <input
            type="checkbox"
            checked={isTentative}
            onChange={(e) => setIsTentative(e.target.checked)}
            className="w-[15px] h-[15px] cursor-pointer"
          />
          <span className="text-[0.82rem]">
            가예약으로 등록
            <span className="text-[0.72rem] text-mu ml-1">(취소 시 기록 없이 삭제)</span>
          </span>
        </label>
      )}

      {!isFixed && (
        <div className="mb-2 px-1">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={isFree}
              onChange={(e) => {
                setIsFree(e.target.checked);
                if (!e.target.checked) setFreeReason("");
              }}
              className="w-[15px] h-[15px] cursor-pointer"
            />
            <span className="text-[0.82rem]">
              🎁 무료 수업
              <span className="text-[0.72rem] text-mu ml-1">(급여 정산에서 제외)</span>
            </span>
          </label>
          {isFree && (
            <div className="mt-2 ml-[22px] flex items-center gap-1.5 flex-wrap">
              {FREE_REASON_PRESETS.map((r) => {
                const on = freeReason === r;
                return (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setFreeReason(on ? "" : r)}
                    className={`px-2 py-0.5 rounded text-[0.74rem] font-semibold border ${
                      on
                        ? "bg-acc text-black border-acc"
                        : "bg-sf2 text-tx border-bd hover:border-acc hover:text-acc"
                    }`}
                  >
                    {r}
                  </button>
                );
              })}
              <input
                type="text"
                placeholder="기타 사유 (선택)"
                value={FREE_REASON_PRESETS.includes(freeReason) ? "" : freeReason}
                onChange={(e) => setFreeReason(e.target.value)}
                className="flex-1 min-w-[110px] bg-sf2 border border-bd text-tx px-2 py-0.5 rounded text-[0.78rem]"
              />
            </div>
          )}
        </div>
      )}

      {!existing && !isTentative && (
        <div className="bg-sf2 rounded-[10px] p-3 mb-1">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              className="sr-only"
              checked={isFixed}
              onChange={(e) => setIsFixed(e.target.checked)}
            />
            <div
              className={`w-10 h-6 rounded-full relative transition ${
                isFixed ? "bg-acc" : "bg-bd"
              }`}
            >
              <div
                className={`w-[18px] h-[18px] bg-white rounded-full absolute top-[3px] shadow transition-transform ${
                  isFixed ? "translate-x-[18px] left-[3px]" : "left-[3px]"
                }`}
              />
            </div>
            <span className="font-bold text-[0.88rem]">고정 수업으로 등록</span>
          </label>
          {isFixed && (
            <div className="mt-3">
              <Field label="시작일">
                <input
                  type="date"
                  value={fixedStart}
                  onChange={(e) => setFixedStart(e.target.value)}
                  className="w-full bg-sf2 border border-bd text-tx px-2.5 py-2 rounded-lg text-[0.84rem]"
                />
              </Field>
              <Field label="종료일">
                <input
                  type="date"
                  value={fixedEnd}
                  disabled={noEnd}
                  onChange={(e) => setFixedEnd(e.target.value)}
                  className="w-full bg-sf2 border border-bd text-tx px-2.5 py-2 rounded-lg text-[0.84rem] disabled:opacity-40"
                />
                <label className="flex items-center gap-1.5 mt-2 cursor-pointer w-fit">
                  <input
                    type="checkbox"
                    checked={noEnd}
                    onChange={(e) => setNoEnd(e.target.checked)}
                    className="w-[15px] h-[15px] cursor-pointer"
                  />
                  <span className="text-[0.76rem] text-mu">종료일 없음 (계속 반복)</span>
                </label>
              </Field>
              <div className="text-[0.74rem] text-acc mt-1 leading-relaxed px-2 py-1.5 bg-[rgba(232,255,71,0.06)] rounded-md">
                {preview}
              </div>
            </div>
          )}
        </div>
      )}

      <div className="flex gap-2 mt-3.5">
        <button
          onClick={onClose}
          className="flex-1 py-2.5 rounded-lg bg-sf2 text-tx font-bold text-[0.83rem] border-none"
        >
          취소
        </button>
        <button
          onClick={save}
          className="flex-1 py-2.5 rounded-lg bg-acc text-black font-bold text-[0.83rem] border-none"
        >
          저장
        </button>
      </div>

      {conflicts && (
        <FixedConflictModal
          db={db}
          tid={tid}
          conflicts={conflicts}
          onCancel={() => setConflicts(null)}
          onKeep={() => {
            setConflicts(null);
            proceedFixedSave(false);
          }}
          onOverwrite={() => {
            setConflicts(null);
            proceedFixedSave(true);
          }}
        />
      )}
    </Modal>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="mb-3">
      <label className="block text-[0.71rem] text-mu mb-1 font-medium">{label}</label>
      {children}
    </div>
  );
}

function prevDay(ds: string): string {
  const d = new Date(ds + "T00:00:00");
  d.setDate(d.getDate() - 1);
  return fmtDateToISO(d);
}

function findConflicts({
  db,
  tid,
  time,
  startISO,
  endISO,
}: {
  db: import("@/lib/types").DB;
  tid: TrainerId;
  time: string;
  startISO: string;
  endISO: string | null;
}): Conflict[] {
  const out: Conflict[] = [];
  const start = new Date(startISO + "T00:00:00");
  const dow = start.getDay() === 0 ? 7 : start.getDay();
  const end = endISO
    ? new Date(endISO + "T00:00:00")
    : new Date(start.getFullYear() + 1, start.getMonth(), start.getDate());
  for (let x = new Date(start); x <= end; x.setDate(x.getDate() + 7)) {
    const ds = fmtDateToISO(x);
    const daySessions = getSessionsForDate(db, ds);
    for (const s of daySessions) {
      if (s.tid !== tid) continue;
      if (s.time !== time) continue;
      const xdow = x.getDay() === 0 ? 7 : x.getDay();
      if (xdow !== dow) continue;
      out.push({ date: ds, sess: s });
    }
  }
  return out;
}
