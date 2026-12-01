import { Body, Controller, ForbiddenException, Get, HttpStatus, Param, Put, Query, Req, Res } from '@nestjs/common'
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger'
import { Request, Response } from 'express'
import { HttpBaseResponse } from '../types/base.response.dto'
import { HolidayCalendarService, SaveHolidayCalendarInput } from '../services/holiday.calendar.service'

type AuthClaims = { id?: string; role?: string[] }

@Controller()
@ApiTags('hr-holiday-calendar')
@ApiBearerAuth()
export class HolidayCalendarController {
  constructor(private readonly holidayCalendarService: HolidayCalendarService) {}

  private getAdminClaims(request: Request): AuthClaims {
    let claims: AuthClaims
    try {
      claims = JSON.parse(request.headers.authorization as string) as AuthClaims
    } catch {
      throw new ForbiddenException('Admin or Superadmin access is required')
    }

    if (!Array.isArray(claims.role) || !claims.role.some((role) => role === 'admin' || role === 'superadmin')) {
      throw new ForbiddenException('Only Admin or Superadmin can manage the holiday calendar')
    }
    return claims
  }

  @Get('/v1/timeoff/holiday-calendar')
  @ApiOperation({ summary: 'Get verified Indonesian holiday calendar for a date range' })
  @ApiQuery({ name: 'start_date', required: true, example: '2027-01-01' })
  @ApiQuery({ name: 'end_date', required: true, example: '2027-12-31' })
  @ApiOkResponse({ type: HttpBaseResponse })
  @ApiBadRequestResponse({ type: HttpBaseResponse })
  async getHolidayCalendar(
    @Query('start_date') startDate: string,
    @Query('end_date') endDate: string,
    @Res() response: Response,
  ): Promise<Response> {
    const result = await this.holidayCalendarService.getPublicCalendar(startDate, endDate)
    return response.status(HttpStatus.OK).send(new HttpBaseResponse('Holiday calendar retrieved', result))
  }

  @Get('/v1/timeoff/holiday-calendar/manage/:year')
  @ApiOperation({ summary: 'Get a holiday calendar year for admin editing' })
  @ApiParam({ name: 'year', type: 'integer' })
  async getHolidayCalendarForAdmin(
    @Param('year') year: string,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<Response> {
    this.getAdminClaims(request)
    const result = await this.holidayCalendarService.getYearForAdmin(Number(year))
    return response.status(HttpStatus.OK).send(new HttpBaseResponse('Holiday calendar retrieved', result))
  }

  @Put('/v1/timeoff/holiday-calendar/manage/:year')
  @ApiOperation({ summary: 'Save holiday calendar year and events (admin only)' })
  @ApiParam({ name: 'year', type: 'integer' })
  @ApiBody({ description: 'Calendar metadata and the complete event list for the selected year' })
  @ApiOkResponse({ type: HttpBaseResponse })
  @ApiBadRequestResponse({ type: HttpBaseResponse })
  async saveHolidayCalendarForAdmin(
    @Param('year') year: string,
    @Body() input: SaveHolidayCalendarInput,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<Response> {
    const claims = this.getAdminClaims(request)
    const result = await this.holidayCalendarService.saveYear(Number(year), input, claims.id)
    return response.status(HttpStatus.OK).send(new HttpBaseResponse('Holiday calendar saved', result))
  }
}
