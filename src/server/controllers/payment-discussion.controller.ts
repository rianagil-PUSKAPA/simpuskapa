import { Body, Controller, Get, HttpStatus, Param, Post, Req, Res } from '@nestjs/common'
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger'
import { Request, Response } from 'express'
import { HttpBaseResponse } from '../types/base.response.dto'
import { PaymentDiscussionService } from '../services/payment-discussion.service'

@Controller()
@ApiTags('payment-discussions')
@ApiBearerAuth()
export class PaymentDiscussionController {
  constructor(private readonly discussionService: PaymentDiscussionService) {}

  @Get('/v1/payment-discussions/recent')
  @ApiOperation({ summary: 'Get recent Payment Request discussions' })
  @ApiOkResponse({ type: HttpBaseResponse })
  async getRecent(@Req() request: Request, @Res() response: Response): Promise<Response> {
    const userClaims = JSON.parse(request.headers.authorization)
    const discussions = await this.discussionService.getRecentDiscussions(userClaims['id'])

    return response
      .status(HttpStatus.OK)
      .send(new HttpBaseResponse('Recent Payment Discussions', discussions))
  }

  @Get('/v1/payment-discussions/:paymentRequestId/access')
  @ApiOperation({ summary: 'Check access to a Payment Request discussion' })
  @ApiOkResponse({ type: HttpBaseResponse })
  async getAccess(
    @Req() request: Request,
    @Res() response: Response,
    @Param('paymentRequestId') paymentRequestId: string,
  ): Promise<Response> {
    const userClaims = JSON.parse(request.headers.authorization)
    const access = await this.discussionService.getAccess(paymentRequestId, userClaims['id'])

    return response.status(HttpStatus.OK).send(new HttpBaseResponse('Discussion access', access))
  }

  @Get('/v1/payment-discussions/:paymentRequestId')
  @ApiOperation({ summary: 'Get a Payment Request discussion' })
  @ApiOkResponse({ type: HttpBaseResponse })
  async getConversation(
    @Req() request: Request,
    @Res() response: Response,
    @Param('paymentRequestId') paymentRequestId: string,
  ): Promise<Response> {
    const userClaims = JSON.parse(request.headers.authorization)
    const discussion = await this.discussionService.getConversation(paymentRequestId, userClaims['id'])

    return response.status(HttpStatus.OK).send(new HttpBaseResponse('Payment Discussion', discussion))
  }

  @Post('/v1/payment-discussions/:paymentRequestId/messages')
  @ApiOperation({ summary: 'Send a message to a Payment Request discussion' })
  @ApiOkResponse({ type: HttpBaseResponse })
  async sendMessage(
    @Req() request: Request,
    @Res() response: Response,
    @Param('paymentRequestId') paymentRequestId: string,
    @Body() payload: { message?: string },
  ): Promise<Response> {
    const userClaims = JSON.parse(request.headers.authorization)
    const message = await this.discussionService.sendMessage(
      paymentRequestId,
      userClaims['id'],
      payload?.message || '',
    )

    return response.status(HttpStatus.CREATED).send(new HttpBaseResponse('Message sent', message))
  }
}
