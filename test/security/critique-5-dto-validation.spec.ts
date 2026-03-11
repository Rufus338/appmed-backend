import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { CreatePatientDto } from '../../src/patient/dto/create-patient.dto';

describe('CRITIQUE #5: DTO Validation', () => {
  it('should reject XSS in firstName', async () => {
    const dto = plainToInstance(CreatePatientDto, {
      firstName: '<script>alert("XSS")</script>',
      lastName: 'Doe',
      dateOfBirth: '1990-01-01',
      gender: 'male',
    });

    const errors = await validate(dto);
    expect(errors.length).toBeGreaterThan(0);
    const firstNameError = errors.find(e => e.property === 'firstName');
    expect(firstNameError).toBeDefined();
  });

  it('should reject SQL injection in lastName', async () => {
    const dto = plainToInstance(CreatePatientDto, {
      firstName: 'John',
      lastName: "'; DROP TABLE patients; --",
      dateOfBirth: '1990-01-01',
      gender: 'male',
    });

    const errors = await validate(dto);
    expect(errors.length).toBeGreaterThan(0);
    const lastNameError = errors.find(e => e.property === 'lastName');
    expect(lastNameError).toBeDefined();
  });

  it('should sanitize whitespace', async () => {
    const dto = plainToInstance(CreatePatientDto, {
      firstName: '  John  ',
      lastName: 'Doe',
      dateOfBirth: '1990-01-01',
      gender: 'male',
    });

    await validate(dto);
    expect(dto.firstName).toBe('John');
  });

  it('should reject invalid email format', async () => {
    const dto = plainToInstance(CreatePatientDto, {
      firstName: 'John',
      lastName: 'Doe',
      dateOfBirth: '1990-01-01',
      gender: 'male',
      email: 'not-an-email',
    });

    const errors = await validate(dto);
    const emailError = errors.find(e => e.property === 'email');
    expect(emailError).toBeDefined();
  });

  it('should accept valid patient data', async () => {
    const dto = plainToInstance(CreatePatientDto, {
      firstName: 'Jean',
      lastName: 'Mutombo',
      dateOfBirth: '1990-01-31',
      gender: 'male',
      email: 'jean.mutombo@example.com',
    });

    const errors = await validate(dto);
    expect(errors.length).toBe(0);
  });
});

