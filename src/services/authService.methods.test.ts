import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "./apiError";
import { authService } from "./authService";
import { httpClient } from "./httpClient";

describe("authService standard endpoints & avatar upload", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("calls staff/patient login, MFA confirm/verify, recovery, refresh, logout, password, and profile endpoints", async () => {
    const postSpy = vi.spyOn(httpClient, "post").mockResolvedValue({} as never);
    const getSpy = vi.spyOn(httpClient, "get").mockResolvedValue({} as never);
    const patchSpy = vi
      .spyOn(httpClient, "patch")
      .mockResolvedValue({} as never);

    await authService.loginStaff({
      identifier: "  doctor_john  ",
      password: "Password@123",
    });
    expect(postSpy).toHaveBeenCalledWith(
      "/v1/auth/staff/login",
      { identifier: "doctor_john", password: "Password@123" },
      { skipAuth: true, skipRefresh: true },
    );

    await authService.loginPatient({
      identifier: " BN-26-0004 ",
      password: "Password@123",
    });
    expect(postSpy).toHaveBeenCalledWith(
      "/v1/auth/patient/login",
      { identifier: "BN-26-0004", password: "Password@123" },
      { skipAuth: true, skipRefresh: true },
    );

    await authService.confirmMfaSetup("mfa-tok", "123 456");
    expect(postSpy).toHaveBeenCalledWith(
      "/v1/auth/mfa/setup/confirm",
      { code: "123456" },
      { token: "mfa-tok", skipRefresh: true },
    );

    await authService.verifyMfa("mfa-tok", "654 321");
    expect(postSpy).toHaveBeenCalledWith(
      "/v1/auth/mfa/verify",
      { code: "654321" },
      { token: "mfa-tok", skipRefresh: true },
    );

    await authService.verifyRecoveryCode("mfa-tok", "ABCD EFGH");
    expect(postSpy).toHaveBeenCalledWith(
      "/v1/auth/mfa/recovery-verify",
      { recoveryCode: "ABCDEFGH" },
      { token: "mfa-tok", skipRefresh: true },
    );

    await authService.refreshToken();
    await authService.logout({ allDevices: true }, { omitAuth: true });
    await authService.changePassword({
      currentPassword: "Old@1234",
      newPassword: "New@1234",
    });
    await authService.getCurrentAccount();
    await authService.getOwnProfile();
    await authService.updateOwnProfile({ address: "Quận 1, TP.HCM" });

    expect(getSpy).toHaveBeenCalledWith("/v1/auth/me", { signal: undefined });
    expect(getSpy).toHaveBeenCalledWith("/v1/auth/me/profile", {
      signal: undefined,
    });
    expect(patchSpy).toHaveBeenCalledWith("/v1/auth/me/profile", {
      address: "Quận 1, TP.HCM",
    });
  });

  it("validates avatar file type/size and uploads via presigned PUT + confirm", async () => {
    const badType = new File(["abc"], "avatar.gif", { type: "image/gif" });
    await expect(authService.uploadOwnAvatar(badType)).rejects.toBeInstanceOf(
      ApiError,
    );

    const emptyFile = new File([], "empty.png", { type: "image/png" });
    await expect(authService.uploadOwnAvatar(emptyFile)).rejects.toBeInstanceOf(
      ApiError,
    );

    const validFile = new File(["png-bytes"], "avatar.png", {
      type: "image/png",
    });
    const postSpy = vi
      .spyOn(httpClient, "post")
      .mockResolvedValueOnce({
        uploadUrl: "https://s3.example/upload",
        objectKey: "avatars/u1.png",
        contentType: "image/png",
        expiresInSeconds: 300,
      } as never)
      .mockResolvedValueOnce({ username: "doctor_john" } as never);

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce(new Response(null, { status: 200 })),
    );

    await authService.uploadOwnAvatar(validFile);
    expect(postSpy).toHaveBeenCalledWith("/v1/auth/me/avatar/confirm", {
      objectKey: "avatars/u1.png",
    });

    // Failed S3 PUT throws ApiError
    postSpy.mockResolvedValueOnce({
      uploadUrl: "https://s3.example/upload",
      objectKey: "avatars/u1.png",
      contentType: "image/png",
      expiresInSeconds: 300,
    } as never);
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce(new Response(null, { status: 500 })),
    );
    await expect(authService.uploadOwnAvatar(validFile)).rejects.toBeInstanceOf(
      ApiError,
    );
  });
});
