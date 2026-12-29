import { Body, Controller, Get, HttpCode, HttpStatus, Post } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import {
  authSessionSchema,
  authUserSchema,
  type LoginInput,
  loginSchema,
  refreshTokenSchema,
  type SignUpInput,
  signUpSchema,
} from '@expense/shared';
import { ApiErrors, RATE_LIMITED } from '../common/api-docs';
import { CurrentUserId, Public } from '../common/auth-decorators';
import { AuthThrottle } from '../common/throttling';
import { AuthService } from './auth.service';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @AuthThrottle()
  @Post('sign-up')
  @ApiOperation({ summary: 'สมัครสมาชิกและเข้าสู่ระบบทันที' })
  @ApiCreatedResponse({ standardSchema: authSessionSchema })
  @ApiErrors({ 400: 'ข้อมูลไม่ถูกต้อง', 409: 'อีเมลนี้ถูกใช้แล้ว', ...RATE_LIMITED })
  signUp(@Body({ schema: signUpSchema }) body: SignUpInput) {
    return this.auth.signUp(body);
  }

  @Public()
  @AuthThrottle()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'เข้าสู่ระบบ' })
  @ApiOkResponse({ standardSchema: authSessionSchema })
  @ApiErrors({
    400: 'ข้อมูลไม่ถูกต้อง',
    401: 'อีเมลหรือรหัสผ่านไม่ถูกต้อง',
    403: 'บัญชีถูกระงับ',
    423: 'ล็อกชั่วคราวเพราะรหัสผ่านผิดครบ 5 ครั้ง',
    ...RATE_LIMITED,
  })
  login(@Body({ schema: loginSchema }) body: LoginInput) {
    return this.auth.login(body);
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'แลก refresh token เป็น token ชุดใหม่' })
  @ApiOkResponse({ standardSchema: authSessionSchema })
  @ApiErrors({
    400: 'ไม่ได้ส่ง refresh token',
    401: 'refresh token ใช้ไม่ได้ ต้องเข้าสู่ระบบใหม่',
    ...RATE_LIMITED,
  })
  refresh(@Body({ schema: refreshTokenSchema }) body: { refreshToken: string }) {
    return this.auth.refresh(body.refreshToken);
  }

  @Public()
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'ออกจากระบบเฉพาะเครื่องนี้ มีผลทันที' })
  @ApiNoContentResponse()
  @ApiErrors({ 400: 'ไม่ได้ส่ง refresh token', ...RATE_LIMITED })
  logout(@Body({ schema: refreshTokenSchema }) body: { refreshToken: string }) {
    return this.auth.logout(body.refreshToken);
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'ข้อมูลผู้ใช้ที่เข้าสู่ระบบอยู่' })
  @ApiOkResponse({ standardSchema: authUserSchema })
  @ApiErrors({ 401: 'ยังไม่ได้เข้าสู่ระบบ หรือบัญชีถูกระงับ', ...RATE_LIMITED })
  me(@CurrentUserId() userId: string) {
    return this.auth.getUser(userId);
  }
}
