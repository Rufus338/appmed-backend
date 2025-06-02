import { forwardRef, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from './user.entity';
import { PasswordHistory } from './password-history.entity';
import { UserService } from './user.service';
import { UserController } from './user.controller';
import { SecurityModule } from '../security/security.module'; // <-- AJOUT
import { LoggerModule } from '../common/logger/logger.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([User, PasswordHistory]),
    forwardRef(() => SecurityModule),
    LoggerModule, // <-- AJOUT
  ],
  controllers: [UserController],
  providers: [UserService],
  exports: [UserService],
})
export class UserModule {}
