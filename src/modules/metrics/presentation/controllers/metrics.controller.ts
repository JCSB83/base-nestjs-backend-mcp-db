import { Controller, Get, Logger, Req, Res } from '@nestjs/common';
import { ApiInternalServerErrorResponse, ApiOkResponse, ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { GetMetricsUseCase } from '../../application/use-cases/get-metrics.use-case';

@ApiTags('Metrics')
@Controller(['metrics'])
export class MetricsController {
    constructor(private readonly getMetricsUseCase: GetMetricsUseCase) {}

    @Get()
    @ApiOperation({
        summary: 'Obtener métricas de la aplicación',
        description: 'Expone las métricas de la aplicación en formato de texto compatible con Prometheus.',
        operationId: 'getMetrics',
    })
    @ApiProduces('text/plain; version=0.0.4; charset=utf-8')
    @ApiOkResponse({
        description: 'Métricas obtenidas correctamente.',
        schema: { type: 'string' },
    })
    @ApiInternalServerErrorResponse({
        description: 'Error al obtener las métricas.',
        schema: { type: 'string', example: 'Error interno del servidor' },
    })
    async getMetrics(@Res() res: Response): Promise<any> {
        const logId: string = res.locals.logId;
        try {
            const metrics = await this.getMetricsUseCase.execute();
            res.set('Content-type', metrics.contentType);
            res.end(metrics.content);
        } catch (error: any) {
            Logger.error(`[${logId}] Error al intentar obtener metricas`, {
                error: error.message,
                stack: error.stack,
            });
            res.status(500).send(`Error interno del servidor`);
        }
    }
}
