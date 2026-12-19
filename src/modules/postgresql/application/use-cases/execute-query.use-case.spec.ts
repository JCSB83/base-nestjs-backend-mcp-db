import { ExecuteQueryUseCase } from './execute-query.use-case';

describe('PostgreSQL ExecuteQueryUseCase', () => {
  const validator = { validate: jest.fn<void, [string]>() };
  const port = { executeQuery: jest.fn() };
  const useCase = new ExecuteQueryUseCase(validator, port);
  beforeEach(() => jest.resetAllMocks());
  it('validates before executing and forwards parameters unchanged', async () => {
    const parameters = [1, 'value', null, true];
    const result = [{ id: 1 }];
    port.executeQuery.mockResolvedValue(result);

    const actual = await useCase.execute(
      'connection-a',
      'SELECT 1',
      parameters,
    );

    expect(actual).toBe(result);
    expect(validator.validate).toHaveBeenCalledWith('SELECT 1');
    expect(jest.mocked(port).executeQuery).toHaveBeenCalledWith(
      'connection-a',
      'SELECT 1',
      parameters,
    );
    expect(validator.validate.mock.invocationCallOrder[0]).toBeLessThan(
      port.executeQuery.mock.invocationCallOrder[0],
    );
  });
  it('supplies empty parameters when omitted', async () => {
    await useCase.execute('connection-a', 'SELECT 1');
    expect(jest.mocked(port).executeQuery).toHaveBeenCalledWith(
      'connection-a',
      'SELECT 1',
      [],
    );
  });
  it('does not access the database when validation fails', async () => {
    const error = new Error('unsafe SQL');
    validator.validate.mockImplementation(() => {
      throw error;
    });

    await expect(
      useCase.execute('connection-a', 'DELETE FROM items'),
    ).rejects.toBe(error);

    expect(jest.mocked(port).executeQuery).not.toHaveBeenCalled();
  });
  it('propagates execution failures', async () => {
    const error = new Error('query timeout');
    port.executeQuery.mockRejectedValue(error);
    await expect(useCase.execute('connection-a', 'SELECT 1')).rejects.toBe(
      error,
    );
  });
});
