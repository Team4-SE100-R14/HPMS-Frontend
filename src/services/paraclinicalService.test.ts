import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, isAbortError } from "./apiError";
import {
  inferParaclinicalContentType,
  paraclinicalService,
  type UploadProgress,
} from "./paraclinicalService";
import { resetTokenStoreForTests, setSession } from "./tokenStore";

function encodeBase64Url(value: string): string {
  return Buffer.from(value, "utf-8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function makeTechJwt(sub = "usr-tech-1"): string {
  const header = encodeBase64Url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = encodeBase64Url(
    JSON.stringify({
      sub,
      role: "PARACLINICAL_TECHNICIAN",
      token_type: "access",
      exp: Math.floor(Date.now() / 1000) + 900,
    }),
  );
  return `${header}.${payload}.sig`;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("inferParaclinicalContentType", () => {
  it("resolves supported extensions even when browser omits file.type", () => {
    expect(
      inferParaclinicalContentType({ name: "ket-qua.PDF", type: "" }),
    ).toBe("application/pdf");
    expect(
      inferParaclinicalContentType({
        name: "xray.dcm",
        type: "application/octet-stream",
      }),
    ).toBe("application/dicom");
    expect(
      inferParaclinicalContentType({ name: "photo.jpg", type: "image/jpeg" }),
    ).toBe("image/jpeg");
    expect(
      inferParaclinicalContentType({ name: "scan.png", type: "image/png" }),
    ).toBe("image/png");
  });

  it("rejects unsupported extensions or mismatched MIME types", () => {
    expect(
      inferParaclinicalContentType({ name: "malware.exe", type: "" }),
    ).toBeNull();
    expect(
      inferParaclinicalContentType({
        name: "spoofed.pdf",
        type: "text/plain",
      }),
    ).toBeNull();
  });
});

describe("paraclinicalService", () => {
  beforeEach(() => {
    resetTokenStoreForTests();
    setSession(makeTechJwt());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    resetTokenStoreForTests();
  });

  it("fetches paginated worklist with type and status filters", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({
        status: 200,
        success: true,
        data: [
          {
            detailId: "CTCLS-26-0001",
            orderId: "CLS-26-0001",
            serviceCode: "XN-CBC",
            serviceName: "Công thức máu",
            serviceType: "LABORATORY",
            status: "PENDING",
            patientId: "BN-26-0001",
            patientName: "Bệnh nhân A",
            orderedAt: "2026-12-08T08:00:00Z",
          },
        ],
        pagination: {
          page: 1,
          size: 10,
          totalElements: 12,
          totalPages: 2,
          hasNext: true,
          hasPrevious: true,
        },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const res = await paraclinicalService.getWorklist({
      type: "LABORATORY",
      status: "PENDING",
      page: 1,
      size: 10,
    });

    expect(res.items).toHaveLength(1);
    expect(res.meta.totalElements).toBe(12);
    const [url] = fetchMock.mock.calls[0] as [string];
    expect(url).toBe(
      "/api/v1/paraclinical/worklist?type=LABORATORY&status=PENDING&page=1&size=10",
    );
  });

  it("executes SINGLE presigned S3 upload without Authorization on PUT", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({
          status: 200,
          success: true,
          data: {
            key: "dev/paraclinical/CTCLS-1/abc.pdf",
            mode: "SINGLE",
            url: "https://s3.example.test/presigned-put",
            headers: { "Content-Type": "application/pdf" },
            uploadId: null,
            partSizeBytes: 0,
            parts: [],
            expiresInSeconds: 300,
          },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse(
          {
            status: 201,
            success: true,
            data: {
              attachmentId: "att_1",
              fileName: "report.pdf",
              mimeType: "application/pdf",
              sizeBytes: 12,
              uploadedAt: "2026-12-08T08:05:00Z",
            },
          },
          201,
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    const uploadFetch = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));
    const file = new File(["%PDF-1.7...\n"], "report.pdf", {
      type: "application/pdf",
    });

    const attachment = await paraclinicalService.uploadAttachment(
      "CTCLS-1",
      file,
      { uploadFetch },
    );

    expect(attachment.attachmentId).toBe("att_1");
    expect(uploadFetch).toHaveBeenCalledTimes(1);
    const [s3Url, s3Init] = uploadFetch.mock.calls[0] as [string, RequestInit];
    expect(s3Url).toBe("https://s3.example.test/presigned-put");
    expect(s3Init.credentials).toBe("omit");
    expect((s3Init.headers as Record<string, string>).Authorization).toBeUndefined();
  });

  it("executes MULTIPART upload across sliced parts, collects ETags, and completes", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({
          status: 200,
          success: true,
          data: {
            key: "dev/paraclinical/CTCLS-2/img.dcm",
            mode: "MULTIPART",
            url: null,
            headers: {},
            uploadId: "upload-xyz",
            partSizeBytes: 5,
            parts: [
              { partNumber: 2, url: "https://s3.example.test/part2" },
              { partNumber: 1, url: "https://s3.example.test/part1" },
            ],
            expiresInSeconds: 300,
          },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse(
          {
            status: 201,
            success: true,
            data: {
              attachmentId: "att_2",
              fileName: "img.dcm",
              mimeType: "application/dicom",
              sizeBytes: 8,
              uploadedAt: "2026-12-08T08:06:00Z",
            },
          },
          201,
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    const uploadFetch = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(null, { status: 200, headers: { ETag: '"etag-1"' } }),
      )
      .mockResolvedValueOnce(
        new Response(null, { status: 200, headers: { ETag: '"etag-2"' } }),
      );

    const progressUpdates: UploadProgress[] = [];
    const file = new File(["12345678"], "img.dcm", {
      type: "application/dicom",
    });

    const attachment = await paraclinicalService.uploadAttachment(
      "CTCLS-2",
      file,
      {
        uploadFetch,
        onProgress: (p) => progressUpdates.push(p),
      },
    );

    expect(attachment.attachmentId).toBe("att_2");
    expect(uploadFetch).toHaveBeenCalledTimes(2);
    expect(uploadFetch.mock.calls[0]?.[0]).toBe("https://s3.example.test/part1");
    expect(uploadFetch.mock.calls[1]?.[0]).toBe("https://s3.example.test/part2");

    const [, completeInit] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(JSON.parse(String(completeInit.body))).toEqual({
      key: "dev/paraclinical/CTCLS-2/img.dcm",
      originalFileName: "img.dcm",
      uploadId: "upload-xyz",
      parts: [
        { partNumber: 1, eTag: '"etag-1"' },
        { partNumber: 2, eTag: '"etag-2"' },
      ],
    });
    expect(progressUpdates.at(-1)?.percent).toBe(100);
  });

  it("calls abortUpload when a multipart upload is aborted mid-flight", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({
          status: 200,
          success: true,
          data: {
            key: "dev/paraclinical/CTCLS-3/scan.dcm",
            mode: "MULTIPART",
            url: null,
            headers: {},
            uploadId: "upload-abort-1",
            partSizeBytes: 5,
            parts: [
              { partNumber: 1, url: "https://s3.example.test/part1" },
              { partNumber: 2, url: "https://s3.example.test/part2" },
            ],
            expiresInSeconds: 300,
          },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({ status: 200, success: true }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const controller = new AbortController();
    const uploadFetch = vi.fn().mockImplementationOnce(async () => {
      controller.abort();
      return new Response(null, { status: 200, headers: { ETag: '"etag-1"' } });
    });

    const file = new File(["12345678"], "scan.dcm", {
      type: "application/dicom",
    });

    await expect(
      paraclinicalService.uploadAttachment("CTCLS-3", file, {
        signal: controller.signal,
        uploadFetch,
      }),
    ).rejects.toMatchObject({ name: "AbortError" });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [abortUrl, abortInit] = fetchMock.mock.calls[1] as [
      string,
      RequestInit,
    ];
    expect(abortUrl).toBe(
      "/api/v1/paraclinical/details/CTCLS-3/attachments/abort",
    );
    expect(JSON.parse(String(abortInit.body))).toEqual({
      key: "dev/paraclinical/CTCLS-3/scan.dcm",
      uploadId: "upload-abort-1",
    });
  });

  it("forwards signal to initiateUpload and rejects with ApiError abort when cancelled", async () => {
    const controller = new AbortController();
    const fetchMock = vi
      .fn()
      .mockImplementationOnce(async (_url: string, init?: RequestInit) => {
        expect(init?.signal).toBeDefined();
        controller.abort();
        expect(init?.signal?.aborted).toBe(true);
        throw new DOMException("Aborted", "AbortError");
      });
    vi.stubGlobal("fetch", fetchMock);

    const file = new File(["%PDF-1.7"], "report.pdf", {
      type: "application/pdf",
    });

    let caught: unknown;
    try {
      await paraclinicalService.uploadAttachment("CTCLS-5", file, {
        signal: controller.signal,
      });
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(ApiError);
    expect((caught as ApiError).isAborted).toBe(true);
    expect(isAbortError(caught)).toBe(true);
  });

  it("forwards signal to SINGLE completeUpload and rejects with ApiError abort", async () => {
    const controller = new AbortController();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({
          status: 200,
          success: true,
          data: {
            key: "dev/paraclinical/CTCLS-6/abc.pdf",
            mode: "SINGLE",
            url: "https://s3.example.test/presigned-put",
            headers: { "Content-Type": "application/pdf" },
            uploadId: null,
            partSizeBytes: 0,
            parts: [],
            expiresInSeconds: 300,
          },
        }),
      )
      .mockImplementationOnce(async (_url: string, init?: RequestInit) => {
        expect(init?.signal).toBeDefined();
        controller.abort();
        expect(init?.signal?.aborted).toBe(true);
        throw new DOMException("Aborted", "AbortError");
      });
    vi.stubGlobal("fetch", fetchMock);

    const uploadFetch = vi
      .fn()
      .mockResolvedValue(new Response(null, { status: 200 }));
    const file = new File(["%PDF-1.7"], "report.pdf", {
      type: "application/pdf",
    });

    let caught: unknown;
    try {
      await paraclinicalService.uploadAttachment("CTCLS-6", file, {
        signal: controller.signal,
        uploadFetch,
      });
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(ApiError);
    expect((caught as ApiError).isAborted).toBe(true);
    expect(isAbortError(caught)).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("forwards signal to MULTIPART completeUpload and cleans up via un-aborted abortUpload", async () => {
    const controller = new AbortController();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({
          status: 200,
          success: true,
          data: {
            key: "dev/paraclinical/CTCLS-7/scan.dcm",
            mode: "MULTIPART",
            url: null,
            headers: {},
            uploadId: "upload-complete-abort",
            partSizeBytes: 5,
            parts: [
              { partNumber: 1, url: "https://s3.example.test/part1" },
            ],
            expiresInSeconds: 300,
          },
        }),
      )
      .mockImplementationOnce(async (url: string, init?: RequestInit) => {
        expect(url).toBe(
          "/api/v1/paraclinical/details/CTCLS-7/attachments/complete",
        );
        expect(init?.signal).toBeDefined();
        controller.abort();
        expect(init?.signal?.aborted).toBe(true);
        throw new DOMException("Aborted", "AbortError");
      })
      .mockImplementationOnce(async (url: string, init?: RequestInit) => {
        expect(url).toBe(
          "/api/v1/paraclinical/details/CTCLS-7/attachments/abort",
        );
        expect(init?.signal?.aborted).toBe(false);
        return jsonResponse({ status: 200, success: true });
      });
    vi.stubGlobal("fetch", fetchMock);

    const uploadFetch = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(null, { status: 200, headers: { ETag: '"etag-1"' } }),
      );
    const file = new File(["12345"], "scan.dcm", {
      type: "application/dicom",
    });

    let caught: unknown;
    try {
      await paraclinicalService.uploadAttachment("CTCLS-7", file, {
        signal: controller.signal,
        uploadFetch,
      });
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(ApiError);
    expect((caught as ApiError).isAborted).toBe(true);
    expect(isAbortError(caught)).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("rejects unsupported file extension before hitting initiate endpoint", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const file = new File(["echo"], "bad.exe", { type: "" });

    await expect(
      paraclinicalService.uploadAttachment("CTCLS-4", file),
    ).rejects.toMatchObject({
      errorCode: "CLS_012",
    } satisfies Partial<ApiError>);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("parses paraclinical-order-completed SSE notification", async () => {
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      start(ctrl) {
        ctrl.enqueue(
          encoder.encode(
            'event: paraclinical-order-completed\ndata: {"orderId":"CLS-26-1","encounterId":"LK-26-1","completedAt":"2026-12-08T08:10:00Z"}\n\n',
          ),
        );
        ctrl.close();
      },
    });
    const fetchImpl = vi.fn().mockResolvedValue(
      new Response(stream, {
        status: 200,
        headers: { "Content-Type": "text/event-stream" },
      }),
    );

    const events: unknown[] = [];
    const sub = paraclinicalService.subscribeOrderCompletedEvents({
      fetchImpl,
      onOrderCompleted: (ev) => events.push(ev),
    });

    await new Promise((r) => setTimeout(r, 20));
    sub.close();

    expect(events).toEqual([
      {
        orderId: "CLS-26-1",
        encounterId: "LK-26-1",
        completedAt: "2026-12-08T08:10:00Z",
      },
    ]);
  });

  it("supports doctor-side paraclinical orders: create (with Idempotency-Key), list, get, acknowledge", async () => {
    const sampleOrder = {
      orderId: "CLS-26-009",
      encounterId: "PK-26-0100",
      provisionalDiagnosis: "Nghi viêm phổi",
      status: "COMPLETED",
      orderedAt: "2026-12-14T08:00:00Z",
      orderedByStaffId: "NV-BS-01",
      orderedByName: "BS. Minh",
      acknowledgedAt: null,
      acknowledgedByStaffId: null,
      details: [],
    };

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({ status: 201, success: true, data: sampleOrder }, 201),
      )
      .mockResolvedValueOnce(
        jsonResponse({ status: 200, success: true, data: [sampleOrder] }),
      )
      .mockResolvedValueOnce(
        jsonResponse({ status: 200, success: true, data: sampleOrder }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          status: 200,
          success: true,
          data: {
            ...sampleOrder,
            acknowledgedAt: "2026-12-14T08:30:00Z",
          },
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const created = await paraclinicalService.createOrder(
      "PK-26-0100",
      { provisionalDiagnosis: "Nghi viêm phổi", serviceCodes: ["XN-HH-01"] },
      "cls-key-1234567890",
    );
    expect(created.orderId).toBe("CLS-26-009");
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "/api/v1/encounters/PK-26-0100/paraclinical-orders",
    );
    const headers = fetchMock.mock.calls[0]?.[1]?.headers as
      | Record<string, string>
      | undefined
    expect(headers?.["Idempotency-Key"]).toBe("cls-key-1234567890");

    const listed = await paraclinicalService.listOrders("PK-26-0100");
    expect(listed).toHaveLength(1);

    const single = await paraclinicalService.getOrder("PK-26-0100", "CLS-26-009");
    expect(single.orderId).toBe("CLS-26-009");

    const acked = await paraclinicalService.acknowledgeOrder(
      "PK-26-0100",
      "CLS-26-009",
    );
    expect(acked.acknowledgedAt).toBe("2026-12-14T08:30:00Z");
    expect(fetchMock.mock.calls[3]?.[0]).toBe(
      "/api/v1/encounters/PK-26-0100/paraclinical-orders/CLS-26-009/acknowledge",
    );
  });

  it("supports admin CLS service catalog listing, creation, and updates", async () => {
    const sample = {
      serviceCode: "XN-CRP",
      serviceName: "Định lượng CRP",
      serviceType: "LABORATORY",
      description: "Đánh giá viêm",
      requiresMediaAttachment: false,
      isActive: true,
    };

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({ status: 200, success: true, data: [sample] }),
      )
      .mockResolvedValueOnce(
        jsonResponse({ status: 201, success: true, data: sample }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          status: 200,
          success: true,
          data: { ...sample, isActive: false },
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const listed = await paraclinicalService.listAdminServices({
      type: "LABORATORY",
      q: "crp",
    });
    expect(listed).toHaveLength(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "/api/v1/admin/paraclinical-services?type=LABORATORY&q=crp",
    );

    const created = await paraclinicalService.createAdminService({
      serviceCode: " xn-crp ",
      serviceName: " Định lượng CRP ",
      serviceType: "LABORATORY",
      description: " Đánh giá viêm ",
      requiresMediaAttachment: false,
    });
    expect(created.serviceCode).toBe("XN-CRP");
    const createBody = JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body));
    expect(createBody.serviceCode).toBe("XN-CRP");

    const updated = await paraclinicalService.updateAdminService("XN-CRP", {
      isActive: false,
    });
    expect(updated.isActive).toBe(false);
    expect(fetchMock.mock.calls[2]?.[0]).toBe(
      "/api/v1/admin/paraclinical-services/XN-CRP",
    );
    expect(fetchMock.mock.calls[2]?.[1]?.method).toBe("PATCH");
  });
});
