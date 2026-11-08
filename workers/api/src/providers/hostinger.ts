import { HOSTINGER_DEFERRED_COPY } from "@emailcapain/domain";

export async function startHostinger(_fetchImpl: (input: string) => Promise<Response>): Promise<{
  state: "deferred";
  message: string;
}> {
  return { state: "deferred", message: HOSTINGER_DEFERRED_COPY };
}
