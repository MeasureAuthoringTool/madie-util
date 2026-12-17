import useTerminologyServiceApi, {
  CodeSystemJobStatus,
  CustomCqlCode,
  FailedCodeSystemStatus,
  TerminologyServiceApi,
} from "./useTerminologyServiceApi";
import { ServiceConfig, ServiceContext } from "./ServiceContext";
import axios from "../api/axios-instance";
import * as React from "react";
import { renderHook } from "@testing-library/react-hooks";

jest.mock("../api/axios-instance");
const mockedAxios = axios as jest.Mocked<typeof axios>;

const mockConfig: ServiceConfig = {
  terminologyService: {
    baseUrl: "url",
  },
  measureService: {
    baseUrl: "",
  },
  elmTranslationService: {
    baseUrl: "",
  },
};

jest.mock("../hooks/useOktaTokens", () =>
  jest.fn(() => ({
    getAccessToken: () => "test.jwt",
  }))
);

describe("useTerminologyServiceApi", () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  describe("TerminologyServiceApi", () => {
    let api: TerminologyServiceApi;
    const baseUrl = "url";
    const getAccessToken = () => "test.jwt";

    beforeEach(() => {
      api = new TerminologyServiceApi(baseUrl, getAccessToken);
    });

    afterEach(() => {
      jest.clearAllMocks();
    });

    describe("getValueSet", () => {
      const locator = "1:23-1:80";
      const oid = "urn:oid:2.16.840.1.113883.3.464.1003.101.12.1001";
      const valueSetUrl =
        "http://cts.nlm.nih.gov/fhir/ValueSet/2.16.840.1.113883.3.464.1003.101.12.1001";
      const valueSet = {
        resourceType: "ValueSet",
        id: "2.16.840.1.113883.3.464.1003.101.12.1001",
        url: valueSetUrl,
        status: "active",
        errorMsg: "",
      };
      const fhirEndpoint = `${baseUrl}/terminology/value-sets/fhir`;
      const qdmEndpoint = `${baseUrl}/vsac/valueset`;
      const fhirBody = (url: string) => ({
        profile: "",
        includeDraft: "true",
        activeOnly: "true",
        includeExpansion: false,
        valueSetParams: [{ url }],
      });
      const fhirConfig = {
        headers: {
          Authorization: "Bearer test.jwt",
          "Content-Type": "application/json",
        },
      };

      describe("when not logged into UMLS", () => {
        it.each(["QDM", "QI-Core", ""])(
          "returns unauthorized ValueSet without calling the API for model '%s'",
          async (model) => {
            const result = await api.getValueSet(locator, false, model, oid, [
              valueSetUrl,
            ]);

            expect(result).toEqual({
              resourceType: "ValueSet",
              id: oid,
              url: locator,
              status: "unauthorized",
              errorMsg: "Please log in to UMLS",
            });
            expect(mockedAxios.get).not.toHaveBeenCalled();
            expect(mockedAxios.put).not.toHaveBeenCalled();
          }
        );

        it("returns undefined id when no oid is supplied", async () => {
          const result = await api.getValueSet(locator, false, "QDM");

          expect(result.id).toBeUndefined();
          expect(result.status).toBe("unauthorized");
        });
      });

      describe("QDM model", () => {
        it("calls the VSAC endpoint with the oid and returns the data", async () => {
          mockedAxios.get.mockResolvedValueOnce({ data: valueSet });

          const result = await api.getValueSet(locator, true, "QDM", oid);

          expect(mockedAxios.get).toHaveBeenCalledTimes(1);
          expect(mockedAxios.get).toHaveBeenCalledWith(qdmEndpoint, {
            headers: {
              Authorization: "Bearer test.jwt",
              "Content-Type": "text/plain",
            },
            params: { oid },
            timeout: 15000,
          });
          expect(mockedAxios.put).not.toHaveBeenCalled();
          expect(result).toEqual(valueSet);
        });

        it("ignores valueSetUrl and still queries by oid", async () => {
          mockedAxios.get.mockResolvedValueOnce({ data: valueSet });

          await api.getValueSet(locator, true, "QDM", oid, [valueSetUrl]);

          expect(mockedAxios.get).toHaveBeenCalledWith(
            qdmEndpoint,
            expect.objectContaining({ params: { oid } })
          );
          expect(mockedAxios.put).not.toHaveBeenCalled();
        });

        it.each([
          ["empty string", ""],
          ["undefined", undefined],
          ["null", null],
        ])(
          "treats a %s model as QDM and uses the VSAC endpoint",
          async (_label, model) => {
            mockedAxios.get.mockResolvedValueOnce({ data: valueSet });

            const result = await api.getValueSet(
              locator,
              true,
              model as unknown as string,
              oid
            );

            expect(mockedAxios.get).toHaveBeenCalledWith(
              qdmEndpoint,
              expect.objectContaining({ params: { oid } })
            );
            expect(mockedAxios.put).not.toHaveBeenCalled();
            expect(result).toEqual(valueSet);
          }
        );

        it("returns an error ValueSet when the request fails", async () => {
          mockedAxios.get.mockRejectedValueOnce({
            message: "Request failed",
            status: 500,
          });

          const result = await api.getValueSet(locator, true, "QDM", oid);

          expect(result).toEqual({
            resourceType: "ValueSet",
            id: oid,
            url: locator,
            status: 500,
            errorMsg: `Request failed for oid = ${oid} location = ${locator}`,
          });
        });

        it("returns undefined status when the error has no status", async () => {
          mockedAxios.get.mockRejectedValueOnce(new Error("Network Error"));

          const result = await api.getValueSet(locator, true, "QDM", oid);

          expect(result.status).toBeUndefined();
          expect(result.errorMsg).toBe(
            `Network Error for oid = ${oid} location = ${locator}`
          );
        });
      });

      describe("FHIR model", () => {
        it.each(["QI-Core v4.1.1", "QI-Core v6.0.0", "FHIR"])(
          "calls the FHIR endpoint with the valueSetUrl for model '%s'",
          async (model) => {
            mockedAxios.put.mockResolvedValueOnce({ data: valueSet });

            const result = await api.getValueSet(locator, true, model, oid, [
              valueSetUrl,
            ]);

            expect(mockedAxios.put).toHaveBeenCalledTimes(1);
            expect(mockedAxios.put).toHaveBeenCalledWith(
              fhirEndpoint,
              fhirBody(valueSetUrl),
              fhirConfig
            );
            expect(mockedAxios.get).not.toHaveBeenCalled();
            expect(result).toEqual(valueSet);
          }
        );

        it("falls back to the oid when valueSetUrl is not provided", async () => {
          mockedAxios.put.mockResolvedValueOnce({ data: valueSet });

          await api.getValueSet(locator, true, "QI-Core", oid);

          expect(mockedAxios.put).toHaveBeenCalledWith(
            fhirEndpoint,
            fhirBody(oid),
            fhirConfig
          );
        });

        it("falls back to the oid when valueSetUrls contains only an empty string", async () => {
          mockedAxios.put.mockResolvedValueOnce({ data: valueSet });

          await api.getValueSet(locator, true, "QI-Core", oid, [""]);

          expect(mockedAxios.put).toHaveBeenCalledWith(
            fhirEndpoint,
            fhirBody(oid),
            fhirConfig
          );
        });

        it("falls back to the oid when valueSetUrls is an empty list", async () => {
          mockedAxios.put.mockResolvedValueOnce({ data: valueSet });

          await api.getValueSet(locator, true, "QI-Core", oid, []);

          expect(mockedAxios.put).toHaveBeenCalledWith(
            fhirEndpoint,
            fhirBody(oid),
            fhirConfig
          );
        });

        it("sends an empty url when neither valueSetUrl nor oid is provided", async () => {
          mockedAxios.put.mockResolvedValueOnce({ data: valueSet });

          await api.getValueSet(locator, true, "QI-Core");

          expect(mockedAxios.put).toHaveBeenCalledWith(
            fhirEndpoint,
            fhirBody(""),
            fhirConfig
          );
        });

        it.each([
          ["double quotes", `"${valueSetUrl}"`],
          ["single quotes", `'${valueSetUrl}'`],
          ["mixed repeated quotes", `'"${valueSetUrl}"'`],
          ["trailing whitespace", `${valueSetUrl}   `],
          ["quotes and trailing whitespace", `"${valueSetUrl} "`],
        ])("cleans a valueSetUrl wrapped in %s", async (_label, rawUrl) => {
          mockedAxios.put.mockResolvedValueOnce({ data: valueSet });

          await api.getValueSet(locator, true, "QI-Core", oid, [rawUrl]);

          expect(mockedAxios.put).toHaveBeenCalledWith(
            fhirEndpoint,
            fhirBody(valueSetUrl),
            fhirConfig
          );
        });

        it("sends every provided valueSetUrl as a separate valueSetParam", async () => {
          const secondUrl =
            "http://cts.nlm.nih.gov/fhir/ValueSet/2.16.840.1.113762.1.4.1";
          mockedAxios.put.mockResolvedValueOnce({ data: valueSet });

          await api.getValueSet(locator, true, "QI-Core", oid, [
            `'${valueSetUrl}'`,
            "",
            secondUrl,
          ]);

          expect(mockedAxios.put).toHaveBeenCalledWith(
            fhirEndpoint,
            {
              ...fhirBody(valueSetUrl),
              valueSetParams: [{ url: valueSetUrl }, { url: secondUrl }],
            },
            fhirConfig
          );
        });

        it("cleans quotes from the oid when used as fallback", async () => {
          mockedAxios.put.mockResolvedValueOnce({ data: valueSet });

          await api.getValueSet(locator, true, "QI-Core", `"${oid}"`);

          expect(mockedAxios.put).toHaveBeenCalledWith(
            fhirEndpoint,
            fhirBody(oid),
            fhirConfig
          );
        });

        it("returns an error ValueSet when the request fails", async () => {
          mockedAxios.put.mockRejectedValueOnce({
            message: "Request failed with status code 404",
            status: 404,
          });

          const result = await api.getValueSet(locator, true, "QI-Core", oid, [
            valueSetUrl,
          ]);

          expect(result).toEqual({
            resourceType: "ValueSet",
            id: oid,
            url: locator,
            status: 404,
            errorMsg: `Request failed with status code 404 for oid = ${oid} location = ${locator}`,
          });
          expect(mockedAxios.get).not.toHaveBeenCalled();
        });
      });

      it("uses the latest access token on each request", async () => {
        const tokenFn = jest
          .fn()
          .mockReturnValueOnce("token-1")
          .mockReturnValueOnce("token-2");
        const service = new TerminologyServiceApi(baseUrl, tokenFn);
        mockedAxios.get.mockResolvedValueOnce({ data: valueSet });
        mockedAxios.put.mockResolvedValueOnce({ data: valueSet });

        await service.getValueSet(locator, true, "QDM", oid);
        await service.getValueSet(locator, true, "QI-Core", oid, [valueSetUrl]);

        expect(mockedAxios.get).toHaveBeenCalledWith(
          qdmEndpoint,
          expect.objectContaining({
            headers: expect.objectContaining({
              Authorization: "Bearer token-1",
            }),
          })
        );
        expect(mockedAxios.put).toHaveBeenCalledWith(
          fhirEndpoint,
          expect.any(Object),
          expect.objectContaining({
            headers: expect.objectContaining({
              Authorization: "Bearer token-2",
            }),
          })
        );
      });
    });

    describe("checkLogin", () => {
      it("returns true when status is 200", async () => {
        mockedAxios.get.mockResolvedValueOnce({ status: 200 });
        const result = await api.checkLogin();
        expect(mockedAxios.get).toHaveBeenCalledWith(
          `${baseUrl}/vsac/umls-credentials/status`,
          expect.objectContaining({
            headers: {
              Authorization: `Bearer ${getAccessToken()}`,
              "Content-Type": "text/plain",
            },
            timeout: 15000,
          })
        );
        expect(result).toBe(true);
      });

      it("throws error when axios fails", async () => {
        mockedAxios.get.mockRejectedValueOnce(new Error("fail"));
        await expect(api.checkLogin()).rejects.toThrow("fail");
      });

      it("returns false when status is not 200", async () => {
        mockedAxios.get.mockResolvedValueOnce({ status: 401 });
        const result = await api.checkLogin();
        expect(result).toBe(false);
      });
      describe("validateCodes", () => {
        const codes = [
          {
            code: "123",
            codeSystem: {
              oid: "2.16.840",
            },
          },
        ] as unknown as CustomCqlCode[];

        it("returns processed errors when not logged into UMLS", async () => {
          const result = await api.validateCodes(codes, false, "QI-Core");

          expect(result).toEqual([
            {
              code: "123",
              errorMessage: "Please Login to UMLS",
              valid: false,
              codeSystem: {
                oid: "2.16.840",
                errorMessage: "Please Login to UMLS",
                valid: false,
              },
            },
          ]);

          expect(mockedAxios.put).not.toHaveBeenCalled();
        });

        it("returns response data when validation succeeds", async () => {
          const responseData = [{ code: "123", valid: true }];

          mockedAxios.put.mockResolvedValueOnce({
            status: 200,
            data: responseData,
          });

          const result = await api.validateCodes(codes, true, "QI-Core");

          expect(mockedAxios.put).toHaveBeenCalledWith(
            `${baseUrl}/vsac/validations/codes?model=QI-Core`,
            codes,
            {
              headers: {
                Authorization: `Bearer ${getAccessToken()}`,
              },
            }
          );

          expect(result).toEqual(responseData);
        });

        it("returns processed errors when response status is not 200", async () => {
          mockedAxios.put.mockResolvedValueOnce({
            status: 500,
            data: [],
          });

          const result = await api.validateCodes(codes, true, "QI-Core");

          expect(result).toEqual([
            {
              code: "123",
              errorMessage: "Unable to validate code, Please contact HelpDesk",
              valid: false,
              codeSystem: {
                oid: "2.16.840",
                errorMessage:
                  "Unable to validate code, Please contact HelpDesk",
                valid: false,
              },
            },
          ]);
        });

        it("returns processed errors when axios throws", async () => {
          mockedAxios.put.mockRejectedValueOnce(new Error("fail"));

          const result = await api.validateCodes(codes, true, "QI-Core");

          expect(result).toEqual([
            {
              code: "123",
              errorMessage: "Unable to validate code, Please contact HelpDesk",
              valid: false,
              codeSystem: {
                oid: "2.16.840",
                errorMessage:
                  "Unable to validate code, Please contact HelpDesk",
                valid: false,
              },
            },
          ]);
        });
      });
      describe("searchValueSets", () => {
        it("returns search results when request succeeds", async () => {
          const searchValues = {
            oid: "1.2.3.4",
            name: "Test VS",
          };

          const responseData = {
            resultBundle: "bundle",
            valueSets: [
              {
                oid: "1.2.3.4",
                name: "Test VS",
              },
            ],
          };

          mockedAxios.get.mockResolvedValueOnce({
            data: responseData,
          });

          const result = await api.searchValueSets(searchValues);

          expect(mockedAxios.get).toHaveBeenCalledWith(
            `${baseUrl}/terminology/search-value-sets?oid=1.2.3.4&name=Test VS`,
            {
              headers: {
                Authorization: `Bearer ${getAccessToken()}`,
              },
            }
          );

          expect(result).toEqual(responseData);
        });

        it("returns undefined when axios throws", async () => {
          const consoleSpy = jest
            .spyOn(console, "error")
            .mockImplementation(() => {});

          mockedAxios.get.mockRejectedValueOnce(new Error("fail"));

          const result = await api.searchValueSets({
            oid: "1.2.3.4",
          });

          expect(result).toBeUndefined();
          expect(consoleSpy).toHaveBeenCalled();

          consoleSpy.mockRestore();
        });
      });
    });

    describe("loginUMLS", () => {
      it("returns status and response when status is 200", async () => {
        mockedAxios.post.mockResolvedValueOnce({ status: 200, data: "ok" });
        const result = await api.loginUMLS("api-key");
        expect(mockedAxios.post).toHaveBeenCalledWith(
          `${baseUrl}/vsac/umls-credentials`,
          "api-key",
          expect.objectContaining({
            headers: {
              Authorization: `Bearer ${getAccessToken()}`,
              "Content-Type": "text/plain",
            },
            timeout: 15000,
          })
        );
        expect(result).toBe("status: 200 response: ok");
      });

      it("throws error when axios fails", async () => {
        mockedAxios.post.mockRejectedValueOnce(new Error("fail"));
        await expect(api.loginUMLS("api-key")).rejects.toThrow("fail");
      });

      it("returns 'failure' when status is not 200", async () => {
        mockedAxios.post.mockResolvedValueOnce({ status: 401, data: "bad" });
        const result = await api.loginUMLS("api-key");
        expect(result).toBe("failure");
      });
    });

    describe("logoutUMLS", () => {
      it("returns true when status is 200", async () => {
        mockedAxios.delete.mockResolvedValueOnce({ status: 200 });
        const result = await api.logoutUMLS();
        expect(mockedAxios.delete).toHaveBeenCalledWith(
          `${baseUrl}/vsac/umls-credentials`,
          expect.objectContaining({
            headers: {
              Authorization: `Bearer ${getAccessToken()}`,
              "Content-Type": "text/plain",
            },
            timeout: 15000,
          })
        );
        expect(result).toBe(true);
      });

      it("throws error when axios fails", async () => {
        mockedAxios.delete.mockRejectedValueOnce(new Error("fail"));
        await expect(api.logoutUMLS()).rejects.toThrow("fail");
      });

      it("returns false when status is not 200", async () => {
        mockedAxios.delete.mockResolvedValueOnce({ status: 401 });
        const result = await api.logoutUMLS();
        expect(result).toBe(false);
      });
    });

    describe("getCodeSystemJobStatus", () => {
      it.each([
        CodeSystemJobStatus.COMPLETED,
        CodeSystemJobStatus.COMPLETED_WITH_FAILURES,
        CodeSystemJobStatus.FAILED,
      ])("returns the latest code system job status %s", async (status) => {
        //given
        const jobState = {
          status,
          completedAt: "2026-11-09T15:04:05Z",
        };
        mockedAxios.get.mockResolvedValueOnce({
          status: 200,
          data: jobState,
        });

        //when
        const result = await api.getCodeSystemJobStatus();

        //then
        expect(mockedAxios.get).toHaveBeenCalledWith(
          `${baseUrl}/terminology/admin/code-system-job-status`,
          {
            headers: {
              Authorization: `Bearer ${getAccessToken()}`,
            },
          }
        );
        expect(result).toEqual(jobState);
      });

      it("returns undefined when no job has run yet", async () => {
        mockedAxios.get.mockResolvedValueOnce({ status: 204, data: "" });

        expect(await api.getCodeSystemJobStatus()).toBeUndefined();
      });

      it("rejects when the request fails", async () => {
        mockedAxios.get.mockRejectedValueOnce(new Error("fail"));

        await expect(api.getCodeSystemJobStatus()).rejects.toThrow("fail");
      });
    });

    describe("getFailedCodeSystemRuns", () => {
      const run = {
        jobId: "job-1",
        startedAt: "2026-11-10T02:00:00Z",
        completedAt: "2026-11-10T02:05:00Z",
        status: CodeSystemJobStatus.COMPLETED_WITH_FAILURES,
        codeSystems: [
          {
            fullUrl: "http://loinc.org",
            version: "2.78",
            status: FailedCodeSystemStatus.FAILED,
            message: "save blew up",
          },
        ],
      };

      it("requests the four most recent runs by default", async () => {
        mockedAxios.get.mockResolvedValueOnce({ status: 200, data: [run] });

        const result = await api.getFailedCodeSystemRuns();

        expect(mockedAxios.get).toHaveBeenCalledWith(
          `${baseUrl}/terminology/admin/code-system-job-failures`,
          {
            headers: {
              Authorization: `Bearer ${getAccessToken()}`,
            },
            params: { runs: 4 },
            signal: undefined,
          }
        );
        expect(result).toEqual([run]);
      });

      it("requests the configured number of runs and forwards the abort signal", async () => {
        mockedAxios.get.mockResolvedValueOnce({ status: 200, data: [] });
        const controller = new AbortController();

        const result = await api.getFailedCodeSystemRuns(6, controller.signal);

        expect(mockedAxios.get).toHaveBeenCalledWith(
          `${baseUrl}/terminology/admin/code-system-job-failures`,
          expect.objectContaining({
            params: { runs: 6 },
            signal: controller.signal,
          })
        );
        expect(result).toEqual([]);
      });

      it("returns an empty list when the response has no body", async () => {
        mockedAxios.get.mockResolvedValueOnce({ status: 200, data: undefined });

        expect(await api.getFailedCodeSystemRuns()).toEqual([]);
      });

      it("throws a readable error when the request fails", async () => {
        mockedAxios.get.mockRejectedValueOnce(new Error("boom"));

        await expect(api.getFailedCodeSystemRuns()).rejects.toThrow(
          "Unable to retrieve the failed code systems for recent update job runs."
        );
      });

      it.each(["CanceledError", "AbortError"])(
        "rethrows a %s so a cancelled report is not reported as a failure",
        async (name) => {
          const cancelled = new Error("canceled");
          cancelled.name = name;
          mockedAxios.get.mockRejectedValueOnce(cancelled);

          await expect(api.getFailedCodeSystemRuns()).rejects.toBe(cancelled);
        }
      );
    });

    describe("updateValueSets", () => {
      it("submits an update request and accepts a 202 response", async () => {
        mockedAxios.get.mockResolvedValueOnce({ status: 202 });

        await expect(
          api.updateValueSets("FHIR", "1.0")
        ).resolves.toBeUndefined();
        expect(mockedAxios.get).toHaveBeenCalledWith(
          `${baseUrl}/terminology/admin/implementation-guides/update-value-sets`,
          {
            headers: { Authorization: `Bearer ${getAccessToken()}` },
            params: { ig: "FHIR", version: "1.0" },
          }
        );
      });

      it("reports when an update is already in progress", async () => {
        mockedAxios.get.mockRejectedValueOnce({ response: { status: 409 } });

        await expect(api.updateValueSets()).rejects.toThrow(
          "VSES Data Update already in progress"
        );
      });

      it("preserves the generic error and server message for other failures", async () => {
        mockedAxios.get.mockRejectedValueOnce({
          response: { status: 500, data: { message: "Service unavailable" } },
        });

        await expect(api.updateValueSets()).rejects.toThrow(
          "An error occurred while updating Value Sets. Please try again. If the error persists, please contact the help desk.: Service unavailable"
        );
      });

      it("reports the generic error for network failures", async () => {
        mockedAxios.get.mockRejectedValueOnce(new Error("Network error"));

        await expect(api.updateValueSets()).rejects.toThrow(
          "An error occurred while updating Value Sets. Please try again. If the error persists, please contact the help desk."
        );
      });
    });

    describe("deleteValueSet", () => {
      it("calls delete value set endpoint and returns the response", async () => {
        const response = {
          status: 204,
        };

        mockedAxios.delete.mockResolvedValueOnce(response);

        const result = await api.deleteValueSet("test"); // #nosec

        expect(mockedAxios.delete).toHaveBeenCalledWith(
          `${baseUrl}/terminology/admin/value-set/test`,
          {
            headers: {
              Authorization: `Bearer ${getAccessToken()}`,
            },
          }
        );

        expect(result).toEqual(response);
      });
    });

    describe("getValueSetExpansionByUrlAndVersion", () => {
      it("gets the value set expansion by URL and version", async () => {
        const url = "http://example.org/fhir/ValueSet/test";
        const version = "1.0.0";
        const expansion = {
          url,
          version,
          valueSetExpansion: '{"resourceType":"ValueSet"}',
          errorCode: null,
        };
        mockedAxios.get.mockResolvedValueOnce({ data: expansion });

        const result = await api.getValueSetExpansionByUrlAndVersion(
          url,
          version
        );

        expect(mockedAxios.get).toHaveBeenCalledWith(
          `${baseUrl}/terminology/value-set/expand`,
          {
            headers: {
              Authorization: `Bearer ${getAccessToken()}`,
            },
            params: { url, version },
          }
        );
        expect(result).toEqual(expansion);
      });
    });

    describe("addValueSet", () => {
      const validValueSet = {
        url: "http://example.org/fhir/ValueSet/test",
        version: "1.0.0",
        lastUpdated: "2026-08-13T16:54:04.022Z",
        manuallyModified: true,
        valueSet: '{"resourceType":"ValueSet"}',
      };

      it("posts the value set to the value-set endpoint and returns the data", async () => {
        const created = { id: "vs-1", ...validValueSet };
        (axios.post as jest.Mock).mockResolvedValueOnce({ data: created });

        const result = await api.addValueSet(validValueSet);

        expect(axios.post).toHaveBeenCalledTimes(1);
        expect(axios.post).toHaveBeenCalledWith(
          "url/terminology/admin/value-set",
          validValueSet,
          {
            headers: { Authorization: "Bearer test.jwt" },
          }
        );
        expect(result).toEqual(created);
      });

      it("throws only the validationErrors['/api'] message when present", async () => {
        const apiMessage =
          "The URL in the expansion JSON [http://example.org/fhir/ValueSet/test-1] does not match the provided URL [http://example.org/fhir/ValueSet/test].";
        (axios.post as jest.Mock).mockRejectedValueOnce({
          response: {
            data: {
              message: "Some other generic message",
              validationErrors: {
                "/api": apiMessage,
              },
            },
          },
        });

        await expect(api.addValueSet(validValueSet)).rejects.toThrow(
          apiMessage
        );
      });

      it("appends the server message when there is no validationErrors['/api']", async () => {
        (axios.post as jest.Mock).mockRejectedValueOnce({
          response: { data: { message: "Value set already exists" } },
        });

        await expect(api.addValueSet(validValueSet)).rejects.toThrow(
          "An error occurred while adding the value set. Please try again. If the error persists, please contact the help desk.: Value set already exists"
        );
      });

      it("throws the generic message when the response has no message or validationErrors", async () => {
        (axios.post as jest.Mock).mockRejectedValueOnce({ response: {} });

        await expect(api.addValueSet(validValueSet)).rejects.toThrow(
          "An error occurred while adding the value set. Please try again. If the error persists, please contact the help desk."
        );
      });

      it("falls back to the generic message when there is no response", async () => {
        (axios.post as jest.Mock).mockRejectedValueOnce(
          new Error("Network down")
        );

        await expect(api.addValueSet(validValueSet)).rejects.toThrow(
          "An error occurred while adding the value set. Please try again. If the error persists, please contact the help desk."
        );
      });

      it("uses the latest access token on the request", async () => {
        const tokenFn = jest.fn().mockReturnValue("fresh-token");
        const service = new TerminologyServiceApi("http://test.url", tokenFn);
        (axios.post as jest.Mock).mockResolvedValueOnce({ data: {} });

        await service.addValueSet(validValueSet);

        expect(axios.post).toHaveBeenCalledWith(
          expect.any(String),
          validValueSet,
          expect.objectContaining({
            headers: { Authorization: "Bearer fresh-token" },
          })
        );
      });
    });

    describe("updateValueSet", () => {
      const validValueSet = {
        id: "vs-1",
        url: "http://example.org/fhir/ValueSet/test",
        version: "1.0.0",
        lastUpdated: "2026-08-13T16:54:04.022Z",
        manuallyModified: true,
        valueSet: '{"resourceType":"ValueSet"}',
      };

      it("puts the value set to the value-set endpoint and returns the data", async () => {
        const updated = { ...validValueSet };
        (axios.put as jest.Mock).mockResolvedValueOnce({ data: updated });

        const result = await api.updateValueSet(validValueSet);

        expect(axios.put).toHaveBeenCalledTimes(1);
        expect(axios.put).toHaveBeenCalledWith(
          "url/terminology/admin/value-set",
          validValueSet,
          {
            headers: { Authorization: "Bearer test.jwt" },
          }
        );
        expect(result).toEqual(updated);
      });

      it("throws only the validationErrors['/api'] message when present", async () => {
        const apiMessage = "The updated value set failed validation.";
        (axios.put as jest.Mock).mockRejectedValueOnce({
          response: {
            data: {
              message: "Some other generic message",
              validationErrors: {
                "/api": apiMessage,
              },
            },
          },
        });

        await expect(api.updateValueSet(validValueSet)).rejects.toThrow(
          apiMessage
        );
      });

      it("appends the server message when there is no validationErrors['/api']", async () => {
        (axios.put as jest.Mock).mockRejectedValueOnce({
          response: { data: { message: "Value set already exists" } },
        });

        await expect(api.updateValueSet(validValueSet)).rejects.toThrow(
          "An error occurred while updating the value set. Please try again. If the error persists, please contact the help desk.: Value set already exists"
        );
      });

      it("throws the generic message when the response has no message or validationErrors", async () => {
        (axios.put as jest.Mock).mockRejectedValueOnce({ response: {} });

        await expect(api.updateValueSet(validValueSet)).rejects.toThrow(
          "An error occurred while updating the value set. Please try again. If the error persists, please contact the help desk."
        );
      });

      it("falls back to the generic message when there is no response", async () => {
        (axios.put as jest.Mock).mockRejectedValueOnce(
          new Error("Network down")
        );

        await expect(api.updateValueSet(validValueSet)).rejects.toThrow(
          "An error occurred while updating the value set. Please try again. If the error persists, please contact the help desk."
        );
      });

      it("uses the latest access token on the request", async () => {
        const tokenFn = jest.fn().mockReturnValue("fresh-token");
        const service = new TerminologyServiceApi("http://test.url", tokenFn);
        (axios.put as jest.Mock).mockResolvedValueOnce({ data: {} });

        await service.updateValueSet(validValueSet);

        expect(axios.put).toHaveBeenCalledWith(
          expect.any(String),
          validValueSet,
          expect.objectContaining({
            headers: { Authorization: "Bearer fresh-token" },
          })
        );
      });
    });

    describe("getValueSets", () => {
      it("calls valuesets endpoint with default paging params", async () => {
        const responseData = {
          content: [],
          totalElements: 0,
          totalPages: 0,
          number: 0,
          size: 10,
          numberOfElements: 0,
        };

        (axios.get as jest.Mock).mockResolvedValueOnce({
          data: responseData,
        });

        const result = await api.getValueSets();

        expect(axios.get).toHaveBeenCalledWith(
          "url/terminology/admin/valuesets",
          {
            headers: {
              Authorization: "Bearer test.jwt",
            },
            params: {
              page: 0,
              limit: 10,
            },
          }
        );

        expect(result).toEqual(responseData);
      });

      it("calls valuesets endpoint with custom page and limit", async () => {
        (axios.get as jest.Mock).mockResolvedValueOnce({
          data: {
            content: [],
            totalElements: 0,
            totalPages: 0,
            number: 2,
            size: 25,
            numberOfElements: 0,
          },
        });

        await api.getValueSets(2, 25);

        expect(axios.get).toHaveBeenCalledWith(
          "url/terminology/admin/valuesets",
          {
            headers: {
              Authorization: "Bearer test.jwt",
            },
            params: {
              page: 2,
              limit: 25,
            },
          }
        );
      });

      it("includes sortInfo when provided", async () => {
        (axios.get as jest.Mock).mockResolvedValueOnce({
          data: {
            content: [],
            totalElements: 0,
            totalPages: 0,
            number: 0,
            size: 10,
            numberOfElements: 0,
          },
        });

        await api.getValueSets(1, 20, "lastUpdated,true");

        expect(axios.get).toHaveBeenCalledWith(
          "url/terminology/admin/valuesets",
          {
            headers: {
              Authorization: "Bearer test.jwt",
            },
            params: {
              page: 1,
              limit: 20,
              sortInfo: "lastUpdated,true",
            },
          }
        );
      });

      it("includes sortInfo when provided, and searchTermSupplied", async () => {
        (axios.get as jest.Mock).mockResolvedValueOnce({
          data: {
            content: [],
            totalElements: 0,
            totalPages: 0,
            number: 0,
            size: 10,
            numberOfElements: 0,
          },
        });

        await api.getValueSets(1, 20, "lastUpdated,true", "test");

        expect(axios.get).toHaveBeenCalledWith(
          "url/terminology/admin/valuesets",
          {
            headers: {
              Authorization: "Bearer test.jwt",
            },
            params: {
              page: 1,
              searchTerm: "test",
              limit: 20,
              sortInfo: "lastUpdated,true",
            },
          }
        );
      });

      it("does not include sortInfo when not provided", async () => {
        (axios.get as jest.Mock).mockResolvedValueOnce({
          data: {
            content: [],
            totalElements: 0,
            totalPages: 0,
            number: 0,
            size: 10,
            numberOfElements: 0,
          },
        });

        await api.getValueSets(1, 20);

        expect(axios.get).toHaveBeenCalledWith(
          "url/terminology/admin/valuesets",
          {
            headers: {
              Authorization: "Bearer test.jwt",
            },
            params: {
              page: 1,
              limit: 20,
            },
          }
        );
      });

      it("returns the page data from the response", async () => {
        const responseData = {
          content: [
            {
              id: "vs-1",
              url: "http://example.com/valueset",
              lastUpdated: "2025-01-01T00:00:00Z",
              manuallyModified: true,
            },
          ],
          totalElements: 1,
          totalPages: 1,
          number: 0,
          size: 10,
          numberOfElements: 1,
        };

        (axios.get as jest.Mock).mockResolvedValueOnce({
          data: responseData,
        });

        const result = await api.getValueSets();

        expect(result).toEqual(responseData);
        expect(result.content[0].id).toBe("vs-1");
      });

      it("uses the latest access token on each call", async () => {
        const tokenFn = jest
          .fn()
          .mockReturnValueOnce("token-1")
          .mockReturnValueOnce("token-2");

        const service = new TerminologyServiceApi("http://test.url", tokenFn);

        (axios.get as jest.Mock).mockResolvedValue({
          data: {
            content: [],
            totalElements: 0,
            totalPages: 0,
            number: 0,
            size: 10,
            numberOfElements: 0,
          },
        });

        await service.getValueSets();
        await service.getValueSets();

        expect(axios.get).toHaveBeenNthCalledWith(
          1,
          expect.any(String),
          expect.objectContaining({
            headers: {
              Authorization: "Bearer token-1",
            },
          })
        );

        expect(axios.get).toHaveBeenNthCalledWith(
          2,
          expect.any(String),
          expect.objectContaining({
            headers: {
              Authorization: "Bearer token-2",
            },
          })
        );
      });

      describe("exportCodeSystems", () => {
        it("requests the export workbook as a blob and forwards the abort signal", async () => {
          const signal = new AbortController().signal;
          const blob = new Blob(["code systems"]);

          (axios.put as jest.Mock).mockResolvedValueOnce({ data: blob });

          const result = await api.exportCodeSystems({}, signal);

          expect(axios.put).toHaveBeenCalledWith(
            "url/terminology/admin/codesystems/export",
            {},
            {
              headers: {
                Authorization: "Bearer test.jwt",
                Accept:
                  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
              },
              responseType: "blob",
              signal,
            }
          );
          expect(result).toBe(blob);
        });

        it("throws a friendly error when export fails", async () => {
          const consoleSpy = jest
            .spyOn(console, "error")
            .mockImplementation(() => {});

          (axios.put as jest.Mock).mockRejectedValueOnce(new Error("fail"));

          await expect(api.exportCodeSystems()).rejects.toThrow(
            "Unable to export the code systems."
          );
          expect(consoleSpy).toHaveBeenCalledWith(
            "Unable to export the code systems",
            expect.any(Error)
          );

          consoleSpy.mockRestore();
        });
      });
    });
  });
});

describe("function useTerminologyServiceApi()", () => {
  const wrapper = ({ children }: { children?: React.ReactNode }) =>
    React.createElement(
      ServiceContext.Provider,
      { value: mockConfig },
      children
    );

  it("returns an instance of TerminologyServiceApi", () => {
    const { result } = renderHook(() => useTerminologyServiceApi(), {
      wrapper,
    });
    expect(result.current).toBeInstanceOf(TerminologyServiceApi);
    const internals = result.current as unknown as {
      baseUrl: string;
      getAccessToken: () => string;
    };
    expect(internals.baseUrl).toBe("url");
    expect(typeof internals.getAccessToken).toBe("function");
    expect(internals.getAccessToken()).toBe("test.jwt");
  });
});
