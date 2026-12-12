/**
 * 礼物版的专属信息集中在这里 —— 收礼人、生日、以及"成年"的截止日。
 *
 * 只要改这一个文件，引导文案和默认倒数日都会跟着变。
 */
import type { GiftTheme } from "../types";

/** 收礼人的大名。 */
export const GIFT_NAME = "刘子瑜";

/** 生日（每年重复）。 */
export const BIRTH_MONTH = 4;
export const BIRTH_DAY = 21;

/**
 * 她成年的那一天。
 * 在这天之前，引导里才会出现"即将成年"的祝福；过了这天就只送生日祝福，
 * 免得每年打开都还在说"成年"。
 */
export const ADULT_DATE = "2027-04-21";

/** 本地日期 → `YYYY-MM-DD`，避免 toISOString 的时区偏移。 */
export function isoLocal(date: Date): string {
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

/** 是否已经过了成年日。 */
export function hasReachedAdult(now: Date = new Date()): boolean {
  return isoLocal(now) >= ADULT_DATE;
}

/** 下一次生日的日期（今天生日则返回今天）。 */
export function nextBirthdayISO(now: Date = new Date()): string {
  const month = `${BIRTH_MONTH}`.padStart(2, "0");
  const day = `${BIRTH_DAY}`.padStart(2, "0");
  const year = now.getFullYear();
  const thisYear = `${year}-${month}-${day}`;
  return isoLocal(now) <= thisYear ? thisYear : `${year + 1}-${month}-${day}`;
}

/** 今天是不是她的生日（只看月日，每年都算）。 */
export function isBirthdayToday(now: Date = new Date()): boolean {
  return now.getMonth() + 1 === BIRTH_MONTH && now.getDate() === BIRTH_DAY;
}

/**
 * 实际生效的主题：生日当天强制生日主题，其余时间用用户选的。
 * 用户没选过时，设置里的默认值就是瑜白，所以这里不需要额外兜底。
 */
export function resolveGiftTheme(selected: GiftTheme, now: Date = new Date()): GiftTheme {
  return isBirthdayToday(now) ? "birthday" : selected;
}
