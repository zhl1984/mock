const MOBILE_PREFIXES = new Set([
  "130",
  "131",
  "132",
  "133",
  "134",
  "135",
  "136",
  "137",
  "138",
  "139",
  "145",
  "147",
  "148",
  "149",
  "150",
  "151",
  "152",
  "153",
  "155",
  "156",
  "157",
  "158",
  "159",
  "162",
  "165",
  "166",
  "167",
  "170",
  "171",
  "172",
  "173",
  "175",
  "176",
  "177",
  "178",
  "180",
  "181",
  "182",
  "183",
  "184",
  "185",
  "186",
  "187",
  "188",
  "189",
  "190",
  "191",
  "192",
  "193",
  "195",
  "196",
  "197",
  "198",
  "199",
]);
const MOBILE_PREFIXES_EXTENDED = new Set(["1610"]);

export type NewPasswordFormatInvalidReason = "length" | "categories" | "repeat";

/** 校验新密码格式：长度 8-32，大写、小写、数字至少两类，且不能连续重复 3 个及以上相同字符。 */
export function getPasswordFormatResult(
  password: string,
): NewPasswordFormatInvalidReason | null {
  if (password.length < 8 || password.length > 32) {
    return "length";
  }
  const categoryCount = [/[A-Z]/, /[a-z]/, /\d/].filter((pattern) =>
    pattern.test(password),
  ).length;
  if (categoryCount < 2) {
    return "categories";
  }
  if (/(.)\1{2}/.test(password)) {
    return "repeat";
  }
  return null;
}

/** 手机号必须为 11 位数字，且前几位属于合法号段。 */
export function isValidMobilePhone(phone: string): boolean {
  if (!/^\d{11}$/.test(phone)) {
    return false;
  }
  return (
    MOBILE_PREFIXES_EXTENDED.has(phone.slice(0, 4)) ||
    MOBILE_PREFIXES.has(phone.slice(0, 3))
  );
}
