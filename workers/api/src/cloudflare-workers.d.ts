declare module "cloudflare:workers" {
  export class DurableObject<Env = unknown> {
    ctx: {
      storage: {
        get(key: string): Promise<unknown>;
        put(key: string, value: unknown): Promise<void>;
      };
      blockConcurrencyWhile<T>(callback: () => Promise<T>): Promise<T>;
    };
    env: Env;
    constructor(ctx: DurableObject<Env>["ctx"], env: Env);
  }
  export class WorkflowEntrypoint<Env = unknown, Params = unknown> {
    env: Env;
    constructor(ctx: unknown, env: Env);
  }
  export type WorkflowEvent<Params> = { payload: Params };
  export type WorkflowStep = {
    do<T>(name: string, callback: () => Promise<T>): Promise<T>;
  };
}
