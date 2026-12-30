import { Body, Controller, Get, HttpStatus, Param, Post, Req, Res } from '@nestjs/common'
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger'
import { Request, Response } from 'express'
import { HttpBaseResponse } from '../types/base.response.dto'
import { RequisitionDiscussionService } from '../services/requisition-discussion.service'

@Controller()
@ApiTags('requisition-discussions')
@ApiBearerAuth()
export class RequisitionDiscussionController {
  constructor(private readonly discussionService: RequisitionDiscussionService) {}

  @Get('/v1/requisition-discussions/:rfId/access')
  @ApiOperation({ summary: 'Check access to a Requisition Form discussion' })
  @ApiOkResponse({ type: HttpBaseResponse })
  async getAccess(
    @Req() request: Request,
    @Res() response: Response,
    @Param('rfId') rfId: string,
  ): Promise<Response> {
    const userClaims = JSON.parse(request.headers.authorization)
    const access = await this.discussionService.getAccess(rfId, userClaims['id'])
    return response.status(HttpStatus.OK).send(new HttpBaseResponse('Discussion access', access))
  }

  @Get('/v1/requisition-discussions/:rfId/preview')
  @ApiOperation({ summary: 'Get the latest-message preview for a submitted Requisition Form' })
  @ApiOkResponse({ type: HttpBaseResponse })
  async getPreview(
    @Param('rfId') rfId: string,
    @Res() response: Response,
  ): Promise<Response> {
    const preview = await this.discussionService.getPreview(rfId)
    return response.status(HttpStatus.OK).send(new HttpBaseResponse('Discussion preview', preview))
  }

  @Get('/v1/requisition-discussions/:rfId')
  @ApiOperation({ summary: 'Get a Requisition Form discussion' })
  @ApiOkResponse({ type: HttpBaseResponse })
  async getConversation(
    @Req() request: Request,
    @Res() response: Response,
    @Param('rfId') rfId: string,
  ): Promise<Response> {
    const userClaims = JSON.parse(request.headers.authorization)
    const discussion = await this.discussionService.getConversation(rfId, userClaims['id'])
    return response.status(HttpStatus.OK).send(new HttpBaseResponse('Requisition Form Discussion', discussion))
  }

  @Post('/v1/requisition-discussions/:rfId/messages')
  @ApiOperation({ summary: 'Send a message to a Requisition Form discussion' })
  @ApiOkResponse({ type: HttpBaseResponse })
  async sendMessage(
    @Req() request: Request,
    @Res() response: Response,
    @Param('rfId') rfId: string,
    @Body() payload: { message?: string },
  ): Promise<Response> {
    const userClaims = JSON.parse(request.headers.authorization)
    const message = await this.discussionService.sendMessage(rfId, userClaims['id'], payload?.message || '')
    return response.status(HttpStatus.CREATED).send(new HttpBaseResponse('Message sent', message))
  }
}
