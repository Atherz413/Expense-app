import { LoaderCircle } from 'lucide-react';
import Link from 'next/link';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/utils';

type ButtonVariant = 'primary' | 'secondary' | 'small' | 'danger' | 'link' | 'icon';

type ButtonProps = ComponentProps<'button'> & {
  variant?: ButtonVariant;
  /** กดไม่ได้ระหว่างบันทึก กันการกดสองครั้งแล้วได้รายการซ้ำ */
  loading?: boolean;
  /** ข้อความตอน loading เช่น "กำลังบันทึก..." */
  loadingText?: string;
};

const buttonBase =
  'group relative inline-flex cursor-pointer items-center justify-center font-heading text-base font-semibold ' +
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ' +
  'disabled:cursor-not-allowed disabled:opacity-60';

const variantClass: Record<ButtonVariant, string> = {
  primary: 'h-12 text-primary-foreground',
  danger: 'h-12 text-destructive',
  secondary: 'h-10 text-secondary-foreground',
  // ในแถวรายการ: เห็นสูง 28 แต่พื้นที่กดสูง 44 (design-system 8.6 #6)
  small: 'shrink-0 text-xs font-medium text-secondary-foreground after:absolute after:-inset-2',
  link: 'min-h-11 text-primary underline underline-offset-4',
  icon: 'size-11',
};

export function Button({
  variant = 'primary',
  loading = false,
  loadingText,
  type = 'button',
  disabled,
  className,
  children,
  ...props
}: ButtonProps) {
  const content = loading ? (
    <>
      {/* ปุ่มเล็กสูงเท่าบรรทัดตัวอักษร 12 (16 px) วงหมุนจึงต้องเล็กกว่านั้น ไม่งั้นปุ่มสูงขึ้นตอนกด */}
      <LoaderCircle
        aria-hidden
        className={cn('animate-spin', variant === 'small' ? 'size-3.5' : 'size-5')}
      />
      {loadingText ?? children}
    </>
  ) : (
    children
  );

  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(buttonBase, variantClass[variant], className)}
      {...props}
    >
      <ButtonFrame variant={variant}>{content}</ButtonFrame>
    </button>
  );
}

/** หน้าตาเดียวกับ Button แต่พาไปหน้าอื่น (เป็นลิงก์จริง เปิดแท็บใหม่ได้) */
export function ButtonLink({
  variant = 'primary',
  className,
  children,
  ...props
}: ComponentProps<typeof Link> & { variant?: ButtonVariant }) {
  return (
    <Link className={cn(buttonBase, variantClass[variant], className)} {...props}>
      <ButtonFrame variant={variant}>{children}</ButtonFrame>
    </Link>
  );
}

function ButtonFrame({ variant, children }: { variant: ButtonVariant; children: ReactNode }) {
  switch (variant) {
    case 'primary':
      return (
        <JaggedFrame edgeClass="bg-ink" faceClass="bg-primary">
          {children}
        </JaggedFrame>
      );
    case 'danger':
      return (
        <JaggedFrame edgeClass="bg-destructive" faceClass="bg-card">
          {children}
        </JaggedFrame>
      );
    case 'secondary':
      return (
        // design-system 8.1 #1 #5: เอียง −12° px 24 เงา 2 px Kanit 600 16 / 20
        <span className="flex size-full -skew-x-12 items-center justify-center rounded-md border-2 border-ink bg-secondary px-6 leading-5 shadow-hard-xs group-not-disabled:group-active:translate-[2px] group-not-disabled:group-active:shadow-none group-disabled:shadow-none">
          <span className="inline-flex skew-x-12 items-center gap-2">{children}</span>
        </span>
      );
    case 'small':
      return (
        <span className="flex -skew-x-12 items-center rounded-md border-2 border-ink bg-secondary px-3 py-1 shadow-hard-xs group-not-disabled:group-active:translate-[2px] group-not-disabled:group-active:shadow-none">
          <span className="inline-flex skew-x-12 items-center gap-1 whitespace-nowrap">
            {children}
          </span>
        </span>
      );
    default:
      return <span className="inline-flex items-center gap-2">{children}</span>;
  }
}

/** ทรงหยัก 4 มุม (design-system ข้อ 3.1 #4) เปลี่ยนทรงปุ่มหลักและปุ่มอันตรายที่นี่ที่เดียว */
const JAGGED_SHAPE = '[clip-path:polygon(3%_0,100%_6%,97%_100%,0_94%)]';

/**
 * clip-path ตัด border และ box-shadow ทิ้ง จึงวาดเป็น 3 ชั้นทรงเดียวกัน: เงา ขอบ พื้น
 * ตอนกด ขอบกับพื้นเลื่อนไปทับเงาพอดี เงาจึงหายไปเอง
 */
function JaggedFrame({
  edgeClass,
  faceClass,
  children,
}: {
  edgeClass: string;
  faceClass: string;
  children: ReactNode;
}) {
  return (
    <>
      <span
        aria-hidden
        className={cn(
          'absolute inset-0 translate-1 group-disabled:hidden',
          JAGGED_SHAPE,
          edgeClass,
        )}
      />
      <span className="relative flex size-full items-center justify-center px-4 whitespace-nowrap group-not-disabled:group-active:translate-1">
        <span aria-hidden className={cn('absolute inset-0', JAGGED_SHAPE, edgeClass)} />
        <span aria-hidden className={cn('absolute inset-[3px]', JAGGED_SHAPE, faceClass)} />
        <span className="relative inline-flex items-center gap-2">{children}</span>
      </span>
    </>
  );
}
