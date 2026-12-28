/** รอ work จนกว่า signal จะหยุด ใช้กับงานที่ยกเลิกเองไม่ได้ งานนั้นทำต่อเบื้องหลังแต่ไม่มีใครรอผลแล้ว */
export function untilAborted<Result>(work: Promise<Result>, signal: AbortSignal): Promise<Result> {
  const stopped = new Promise<never>((_resolve, reject) => {
    const stop = () => reject(signal.reason as Error);
    if (signal.aborted) stop();
    else signal.addEventListener('abort', stop, { once: true });
  });
  return Promise.race([work, stopped]);
}
