import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';

export class GetUsersDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    description: 'Search term for username, email or role',
  })
  @IsOptional()
  @IsString()
  search?: string;
} 