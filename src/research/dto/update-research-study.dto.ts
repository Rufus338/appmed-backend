import { PartialType } from '@nestjs/swagger';
import { CreateResearchStudyDto } from './create-research-study.dto';

/** Seule une étude en DRAFT peut être modifiée (vérifié par le service). */
export class UpdateResearchStudyDto extends PartialType(CreateResearchStudyDto) {}
