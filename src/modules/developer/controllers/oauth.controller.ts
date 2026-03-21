import { Body, Controller, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ApplicationsService } from '../services/applications.service';

@ApiTags('Developer OAuth')
@Controller('developer/oauth')
export class OauthController {
  constructor(private readonly applicationsService: ApplicationsService) {}

  @Post('authorize')
  authorizeCode(
    @Body()
    body: {
      clientId: string;
      clientSecret: string;
      redirectUri: string;
      scopes?: string[];
      subjectId?: string;
      state?: string;
    },
  ) {
    return this.applicationsService.issueAuthorizationCode(body);
  }

  @Post('token')
  token(
    @Body()
    body:
      | {
          grantType: 'authorization_code';
          clientId: string;
          clientSecret: string;
          code: string;
          redirectUri: string;
        }
      | {
          grantType: 'client_credentials';
          clientId: string;
          clientSecret: string;
          scopes?: string[];
        },
  ) {
    if (body.grantType === 'authorization_code') {
      return this.applicationsService.exchangeAuthorizationCode({
        clientId: body.clientId,
        clientSecret: body.clientSecret,
        code: body.code,
        redirectUri: body.redirectUri,
      });
    }

    return this.applicationsService.createClientCredentialsToken({
      clientId: body.clientId,
      clientSecret: body.clientSecret,
      scopes: body.scopes,
    });
  }

  @Post('introspect')
  introspect(@Body() body: { token: string }) {
    return this.applicationsService.introspectToken(body.token);
  }
}
