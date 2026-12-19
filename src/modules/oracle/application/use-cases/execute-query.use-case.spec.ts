import { ExecuteQueryUseCase } from './execute-query.use-case';

describe('Oracle ExecuteQueryUseCase', () => {
  const validator = { validate: jest.fn<void, [string]>() };
  const port = { execute: jest.fn() };
  const useCase = new ExecuteQueryUseCase(validator, port);
  beforeEach(() => jest.resetAllMocks());
  it('validates before executing and forwards parameters unchanged', async () => {
    const parameters = [1, 'value', null, true];
    const result = { rowCount: 1, rows: [{ id: 1 }] };
    port.execute.mockResolvedValue(result);

    const actual = await useCase.execute(
      'connection-a',
      'SELECT 1',
      parameters,
    );

    expect(actual).toBe(result);
    expect(validator.validate).toHaveBeenCalledWith('SELECT 1');
    expect(jest.mocked(port).execute).toHaveBeenCalledWith(
      'connection-a',
      'SELECT 1',
      parameters,
    );
    expect(validator.validate.mock.invocationCallOrder[0]).toBeLessThan(
      port.execute.mock.invocationCallOrder[0],
    );
  });
  it('supplies empty parameters when omitted', async () => {
    await useCase.execute('connection-a', 'SELECT 1');
    expect(jest.mocked(port).execute).toHaveBeenCalledWith(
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

    expect(jest.mocked(port).execute).not.toHaveBeenCalled();
  });
  it('propagates execution failures', async () => {
    const error = new Error('query timeout');
    port.execute.mockRejectedValue(error);
    await expect(useCase.execute('connection-a', 'SELECT 1')).rejects.toBe(
      error,
    );
  });
});
