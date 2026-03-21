import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ApiUsageDaily } from '../entities/api-usage-daily.entity';
import { DeveloperEnvironment } from '../entities/api-key.entity';

@Injectable()
export class UsageService {
  constructor(
    @InjectRepository(ApiUsageDaily)
    private readonly usageRepo: Repository<ApiUsageDaily>,
  ) {}

  private getDateKey(d = new Date()): string {
    return d.toISOString().slice(0, 10);
  }

  async trackRequest(input: {
    apiKeyId?: string;
    environment: DeveloperEnvironment;
    latencyMs: number;
    statusCode: number;
    date?: Date;
  }): Promise<void> {
    const date = this.getDateKey(input.date);
    let row = await this.usageRepo.findOne({
      where: {
        date,
        apiKeyId: input.apiKeyId,
        environment: input.environment,
      },
    });

    if (!row) {
      row = this.usageRepo.create({
        date,
        apiKeyId: input.apiKeyId,
        environment: input.environment,
        totalRequests: 0,
        errorCount: 0,
        totalLatencyMs: 0,
        averageLatencyMs: 0,
      });
    }

    row.totalRequests = Number(row.totalRequests) + 1;
    row.totalLatencyMs = Number(row.totalLatencyMs) + input.latencyMs;
    if (input.statusCode >= 400) {
      row.errorCount = Number(row.errorCount) + 1;
    }

    row.averageLatencyMs =
      Number(row.totalLatencyMs) / Math.max(Number(row.totalRequests), 1);

    await this.usageRepo.save(row);
  }

  async getUsageDashboard(days = 30) {
    const end = new Date();
    const start = new Date();
    start.setDate(end.getDate() - days);

    const rows = await this.usageRepo
      .createQueryBuilder('usage')
      .where('usage.date BETWEEN :start AND :end', {
        start: start.toISOString().slice(0, 10),
        end: end.toISOString().slice(0, 10),
      })
      .orderBy('usage.date', 'ASC')
      .getMany();

    const totalRequests = rows.reduce((s, r) => s + Number(r.totalRequests), 0);
    const totalErrors = rows.reduce((s, r) => s + Number(r.errorCount), 0);
    const totalLatency = rows.reduce((s, r) => s + Number(r.totalLatencyMs), 0);

    return {
      days,
      totalRequests,
      errorRate: totalRequests
        ? Number(((totalErrors / totalRequests) * 100).toFixed(2))
        : 0,
      averageLatency: totalRequests
        ? Number((totalLatency / totalRequests).toFixed(2))
        : 0,
      byDay: rows,
    };
  }
}
