import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { loginPathFrom } from '@/lib/auth/route-access';
import { getAccessToken, renewAccessToken, SessionEndedError } from './access-token';

type RequestConfig = InternalAxiosRequestConfig & { isRetry?: boolean };

/** ใช้เรียก api จากหน้าเว็บ แนบ access token และต่ออายุให้เอง */
export const apiClient = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL,
  timeout: 10_000,
});

apiClient.interceptors.request.use(async (config) => {
  config.headers.Authorization = `Bearer ${await withSession(getAccessToken)}`;
  return config;
});

apiClient.interceptors.response.use(undefined, async (error: AxiosError) => {
  const config = error.config as RequestConfig | undefined;
  if (error.response?.status !== 401 || !config || config.isRetry) throw error;
  // ต่ออายุไม่ได้ (เช่น บัญชีถูกระงับ) จะถูกพาไปหน้า login ใน withSession
  await withSession(renewAccessToken);
  return apiClient.request({ ...config, isRetry: true } as RequestConfig);
});

async function withSession(getToken: () => Promise<string>): Promise<string> {
  try {
    return await getToken();
  } catch (error) {
    // โหลดหน้าใหม่ทั้งหน้า เพื่อล้างข้อมูลของบัญชีเดิมที่ค้างในหน่วยความจำ
    if (error instanceof SessionEndedError) {
      window.location.assign(loginPathFrom(window.location.pathname));
    }
    throw error;
  }
}
