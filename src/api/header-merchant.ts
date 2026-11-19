/** 头部商户展示模型，后续接口接入时在 API 层转换。 */
export interface HeaderMerchant {
  name: string;
  contact: string | null;
  phone: string | null;
}

/** 接口未就绪时仅提供当前商户占位；联系人、手机号沿用登录资料，不发起请求。 */
export function getHeaderMerchantPreview(
  member: {
    userName?: string;
    phone?: string | null;
  } | null,
): HeaderMerchant {
  return {
    name: "前端验证",
    contact: member?.userName || null,
    phone: member?.phone || null,
  };
}
