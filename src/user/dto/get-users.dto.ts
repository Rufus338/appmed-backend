import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';

export class GetUsersDto extends PaginationQueryDto {
  // La propriété search est déjà héritée de PaginationQueryDto
}
