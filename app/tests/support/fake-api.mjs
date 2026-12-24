export class ApiError extends Error {
  constructor(kind) {
    super(kind);
    this.kind = kind;
  }
}

/** Máy chủ giả. `addError`, `symptomsError`: loại lỗi trả về; `hold`: giữ lại câu trả lời cho tới khi promise này xong. */
export const server = {};

export function resetServer() {
  Object.assign(server, { addError: null, symptomsError: null, hold: null, added: [], reported: [], entries: new Map() });
}
resetServer();

export async function addBloodPressure(reading, requestId, secondsAgo) {
  if (server.hold) await server.hold;
  if (server.addError) throw new ApiError(server.addError);
  server.added.push({ requestId, secondsAgo });
  // Giống máy chủ thật: cùng một mã yêu cầu thì trả lại lần đo đã ghi, không ghi thêm.
  if (!server.entries.has(requestId)) {
    server.entries.set(requestId, {
      id: `entry-${server.entries.size + 1}`,
      measured_at: new Date(Date.now() - secondsAgo * 1000).toISOString(),
      ...reading,
    });
  }
  return server.entries.get(requestId);
}

export async function reportBloodPressureSymptoms(id) {
  if (server.symptomsError) throw new ApiError(server.symptomsError);
  server.reported.push(id);
  return { id, measured_at: new Date().toISOString(), symptoms: true };
}

export async function listBloodPressures() {
  return [...server.entries.values()];
}

export const listMedications = async () => [];
