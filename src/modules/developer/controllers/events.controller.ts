import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../auth/guards/jwt-auth.guard';
import { EventsService } from '../services/events.service';
import { DeveloperOwnerGuard } from '../guards/developer-owner.guard';

@ApiTags('Developer Events')
@Controller('developer/events')
@UseGuards(JwtAuthGuard, DeveloperOwnerGuard)
@ApiBearerAuth('JWT')
export class EventsController {
  constructor(private readonly eventsService: EventsService) {}

  @Get()
  listEvents() {
    return this.eventsService.listEvents();
  }

  @Post('registry')
  registerEvent(
    @Body()
    body: {
      eventName: string;
      domain: string;
      description: string;
      payloadSchema: Record<string, any>;
      version?: number;
    },
  ) {
    return this.eventsService.registerEvent(body);
  }

  @Post('publish')
  publishEvent(
    @Body() body: { eventName: string; payload: Record<string, any> },
  ) {
    return this.eventsService.publishEvent(body.eventName, body.payload);
  }
}
