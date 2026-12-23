import axios from "../api/axios-instance";
import useOktaTokens from "../hooks/useOktaTokens";
import { wafIntercept } from "../madie-madie-util";
import useServiceConfig from "./useServiceConfig";
import { CqlCode, CqlCodeSystem } from "@madie/cql-antlr-parser/dist/src";
import * as _ from "lodash";
import md5 from "blueimp-md5";
import {
  Bundle,
  Library,
  Measure as FhirMeasure,
  ValueSet as FhirValueSet,
} from "fhir/r4";
import { CqmMeasure, CQL, ValueSet as QdmValueSet } from "cqm-models";
import { ManifestExpansion, DraftValueSetOverride } from "@madie/madie-models";
import { getOidFromString } from "../util/terminologyUtils";

export interface Page<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  number: number;
  size: number;
  numberOfElements: number;
}

// customCqlCode contains validation result from VSAC
// This object can be cached in future, to avoid calling VSAC everytime.
export interface CustomCqlCodeSystem extends CqlCodeSystem {
  valid?: boolean;
  errorMessage?: string;
}
export interface CustomCqlCode extends Omit<CqlCode, "codeSystem"> {
  codeSystem: CustomCqlCodeSystem;
  valid?: boolean;
  errorMessage?: string;
}
export type ValueSet = {
  resourceType: string;
  id: string;
  url: string;
  status: string;
  errorMsg: string;
};

export type ValueSetExpansionErrorCodes =
  | "TOO_COSTLY"
  | "BUSINESS_RULE"
  | "NOT_SUPPORTED"
  | "CODE_INVALID"
  | "NOT_FOUND";

export interface AddValueSetForAdmin {
  url: string;
  version?: string;
  lastUpdated: string;
  manuallyModified: boolean;
  valueSet: string;
}
export interface ValueSetDisplayForAdmin {
  id: string;
  url: string;
  version?: string;
  lastUpdated: string;
  manuallyModified: boolean;
  unavailable: boolean;
  error?: ValueSetExpansionErrorCodes | null;
  valueSet: string;
}

export interface ValueSetDisplayForAdmin {
  id: string;
  url: string;
  version?: string;
  lastUpdated: string;
  manuallyModified: boolean;
  error?: ValueSetExpansionErrorCodes | null;
  valueSet: string;
}

export interface UpdateValueSetForAdmin extends AddValueSetForAdmin {
  id: string;
}

export interface ValueSetSearchResult {
  resultBundle: string;
  valueSets: ValueSetForSearch[];
}

export interface ValueSetForSearch {
  codeSystem?: string;
  name?: string;
  author?: string;
  composedOf?: string;
  effectiveDate?: string;
  lastReviewDate?: string;
  lastUpdated?: string;
  publisher?: string;
  purpose?: string;
  oid?: string;
  status?: string;
  steward?: string;
  title?: string;
  url?: string;
  version?: string;
}

export interface CodeSystem {
  id: string;
  fullUrl: string;
  title?: string;
  name: string;
  version: Version;
  versionId?: string;
  oid: string;
  lastUpdated?: string;
  lastUpdatedUpstream?: string;
  isLatestVersion: boolean;
}

export interface Version {
  fhirVersion: string;
  vsacVersion?: string;
}

export interface CreateCodeSystemRequest {
  title?: string;
  name: string;
  fullUrl: string;
  oid?: string;
  isLatestVersion: boolean;
  version: {
    fhirVersion: string;
    vsacVersion?: string;
  };
}

/* eslint-disable no-unused-vars -- Public enum consumed by madie-admin. */
export enum CodeSystemJobStatus {
  RUNNING = "RUNNING",
  COMPLETED = "COMPLETED",
  COMPLETED_WITH_FAILURES = "COMPLETED_WITH_FAILURES",
  FAILED = "FAILED",
}
/* eslint-enable no-unused-vars */

export interface CodeSystemJobState {
  status: CodeSystemJobStatus;
  completedAt?: string;
}

export enum FailedCodeSystemStatus {
  FAILED = "FAILED",
  SKIPPED = "SKIPPED",
}
export interface FailedCodeSystem {
  fullUrl?: string;
  version?: string;
  status: FailedCodeSystemStatus;
  message?: string;
}
export interface FailedCodeSystemRun {
  jobId: string;
  startedAt: string;
  completedAt?: string;
  status: CodeSystemJobStatus;
  codeSystems: FailedCodeSystem[];
}

export interface ValueSetSearchCriteriaValueSetParam {
  oid?: string;
  url?: string;
  release?: string;
  count?: number;
  offset?: number;
  includeDraft?: boolean;
}

export interface ValueSetsSearchCriteria {
  profile?: string;
  includeDraft?: string;
  activeOnly?: string;
  manifestExpansion?: unknown;
  valueSetParams?: ValueSetSearchCriteriaValueSetParam[];
  includeExpansion?: boolean;
}

export type ValueSetSearchParams = {
  oid: string;
  url?: string;
  release?: string;
  version?: string;
  includeDraft?: boolean;
};

export type FhirValueSetSearchParams = {
  url: string;
  includeDraft?: boolean;
};

/**
 * Identifies one value set to expand. QDM declares value sets by OID and QI-Core by
 * url; the terminology service resolves an OID to its VSAC canonical url when no url
 * is given.
 */
export type ValueSetExpansionParams = {
  oid?: string;
  url?: string;
  includeDraft?: boolean;
};

type QdmValueSetsSearchCriteria = {
  activeOnly: string;
  manifestExpansion: ManifestExpansion;
  valueSetParams: ValueSetSearchParams[];
};

type FhirValueSetsSearchCriteria = {
  profile: string;
  activeOnly: string;
  manifestExpansion?: ManifestExpansion;
  includeExpansion: boolean;
  valueSetParams: FhirValueSetSearchParams[];
};

const cleanValueSetUrl = (url: string): string =>
  url.replace(/^['"]+|['"]+$/g, "").trim();

type CQLCodeWithCodeSystemOid = {
  cqlCode: CQL.CQLCode;
  codeSystemOid: string;
};

const buildExpansionErrorMessage = (
  error: any,
  manifestExpansion: ManifestExpansion,
  helpDeskCode: string
): string => {
  const message = `An error occurred, please try again. If the error persists, please contact the help desk. (${helpDeskCode})`;
  if (error?.response?.data?.diagnostic) {
    const data = error.response.data;
    return `Value Set (${data?.valueSetOid}) could not be expanded using ${
      manifestExpansion ? "Manifest" : "Latest"
    } (${data?.manifestExpansionFullUrl}). Per VSAC, \"${data.diagnostic}\"`;
  }
  if (error?.response?.data?.message) {
    return `${message}: ${error.response.data.message}`;
  }
  return message;
};

export interface ValueSetExpansionResult {
  url: string;
  version: string;
  valueSetExpansion: string;
  errorCode: ValueSetExpansionErrorCodes;
}

export class TerminologyServiceApi {
  constructor(private baseUrl: string, private getAccessToken: () => string) {}

  async getExpansion(
    valueSetParams: FhirValueSetSearchParams[],
    manifestExpansion?: ManifestExpansion,
    draftValueSetOverrides: DraftValueSetOverride[] = []
  ): Promise<FhirValueSet[]> {
    const cleanedParams: FhirValueSetSearchParams[] = (valueSetParams ?? [])
      .filter((param) => !!param?.url)
      .map((param) => {
        const url = cleanValueSetUrl(param.url);
        return {
          url,
          includeDraft: this.shouldIncludeDraft(
            url,
            draftValueSetOverrides,
            manifestExpansion,
            "url"
          ),
        };
      })
      .filter((param) => !!param.url);
    if (!cleanedParams.length) {
      return [];
    }

    const searchCriteria: FhirValueSetsSearchCriteria = {
      profile: "",
      activeOnly: manifestExpansion ? "true" : "false",
      manifestExpansion: manifestExpansion,
      includeExpansion: true,
      valueSetParams: cleanedParams,
    };

    try {
      const response = await axios.put(
        `${this.baseUrl}/terminology/value-sets/fhir`,
        searchCriteria,
        {
          headers: {
            Authorization: `Bearer ${this.getAccessToken()}`,
            "Content-Type": "application/json",
          },
        }
      );
      return response.data;
    } catch (error) {
      throw new Error(
        buildExpansionErrorMessage(
          error,
          searchCriteria.manifestExpansion,
          "003"
        )
      );
    }
  }

  async getValueSetExpansion(
    valueSetParams: ValueSetExpansionParams,
    manifestExpansion?: ManifestExpansion
  ): Promise<FhirValueSet> {
    const url = valueSetParams?.url
      ? cleanValueSetUrl(valueSetParams.url)
      : null;
    const oid = valueSetParams?.oid?.trim() || null;
    if (!url && !oid) {
      return null;
    }

    const searchCriteria: ValueSetsSearchCriteria = {
      profile: "",
      activeOnly: manifestExpansion ? "true" : "false",
      manifestExpansion: manifestExpansion,
      includeExpansion: true,
      valueSetParams: [
        {
          ...(url ? { url } : {}),
          ...(oid ? { oid } : {}),
          includeDraft: !!valueSetParams?.includeDraft,
        },
      ],
    };

    try {
      const response = await axios.put(
        `${this.baseUrl}/terminology/value-sets/fhir`,
        searchCriteria,
        {
          headers: {
            Authorization: `Bearer ${this.getAccessToken()}`,
            "Content-Type": "application/json",
          },
        }
      );
      return response.data?.[0] ?? null;
    } catch (error) {
      throw new Error(
        buildExpansionErrorMessage(error, manifestExpansion, "005")
      );
    }
  }

  async getValueSetsExpansionForBundle(
    measureBundle: Bundle,
    manifestExpansion?: ManifestExpansion,
    draftValueSetOverrides: DraftValueSetOverride[] = []
  ): Promise<FhirValueSet[]> {
    if (!measureBundle) {
      return [];
    }
    const valueSetSearchParams = this.getValueSetUrlsFromBundle(measureBundle);
    if (!valueSetSearchParams?.length) {
      return [];
    }

    const batchSize = 10;
    const batches: FhirValueSetSearchParams[][] = _.chunk(
      valueSetSearchParams,
      batchSize
    );

    const results = await Promise.all(
      batches.map((batch) =>
        this.getExpansion(batch, manifestExpansion, draftValueSetOverrides)
      )
    );

    return results.flat();
  }

  async getValueSetsExpansionForUrls(urls: string[]): Promise<FhirValueSet[]> {
    if (!urls?.length) {
      return [];
    }
    const valueSetSearchParams: FhirValueSetSearchParams[] = urls.map(
      (url) => ({ url })
    );
    return this.getExpansion(valueSetSearchParams);
  }

  async getQdmValueSetsExpansion(
    cqmMeasure: CqmMeasure,
    manifestExpansion: ManifestExpansion,
    signal: AbortSignal,
    draftValueSetOverrides: DraftValueSetOverride[] = []
  ): Promise<QdmValueSet[]> {
    if (!cqmMeasure) {
      return null;
    }

    const valueSetParams = this.getValueSetsOIDsFromCqmMeasure(
      JSON.parse(JSON.stringify(cqmMeasure))
    );

    if (_.isEmpty(valueSetParams)) {
      return [];
    }

    const batchSize = 10;
    const batches: ValueSetSearchParams[][] = _.chunk(
      valueSetParams,
      batchSize
    );

    const results = await Promise.all(
      batches.map((batch) =>
        this.getQdmExpansionBatch(
          batch,
          manifestExpansion,
          signal,
          draftValueSetOverrides
        )
      )
    );

    return results.flat();
  }

  private async getQdmExpansionBatch(
    valueSetParams: ValueSetSearchParams[],
    manifestExpansion: ManifestExpansion,
    signal: AbortSignal,
    draftValueSetOverrides: DraftValueSetOverride[]
  ): Promise<QdmValueSet[]> {
    const searchCriteria: QdmValueSetsSearchCriteria = {
      activeOnly: manifestExpansion ? "true" : "false",
      manifestExpansion: manifestExpansion,
      valueSetParams: valueSetParams.map((param) => ({
        ...param,
        includeDraft: this.shouldIncludeDraft(
          param.oid,
          draftValueSetOverrides,
          manifestExpansion,
          "oid"
        ),
      })),
    };

    try {
      const response = await axios.put(
        `${this.baseUrl}/terminology/value-sets/expansion/qdm`,
        searchCriteria,
        {
          headers: {
            Authorization: `Bearer ${this.getAccessToken()}`,
          },
          signal,
        }
      );
      return response.data;
    } catch (error) {
      // preserve original error to bubble to getQDMValuesets
      if (error.code === "ERR_CANCELED") {
        throw error;
      }
      throw new Error(
        buildExpansionErrorMessage(
          error,
          searchCriteria.manifestExpansion,
          "004"
        )
      );
    }
  }

  private shouldIncludeDraft(
    valueSetIdentifier: string,
    draftValueSetOverrides: DraftValueSetOverride[],
    manifestExpansion: ManifestExpansion,
    identifierType: "oid" | "url"
  ): boolean {
    if (!manifestExpansion) {
      return true;
    }

    return draftValueSetOverrides.some(
      (override) => override[identifierType] === valueSetIdentifier
    );
  }

  getValueSetsOIDsFromCqmMeasure(
    cqmMeasure: CqmMeasure
  ): ValueSetSearchParams[] {
    const uniqueOids = new Set();
    cqmMeasure?.cql_libraries?.forEach((library) => {
      const valueSetDefs = library?.elm?.library?.valueSets?.def;
      if (!_.isEmpty(valueSetDefs)) {
        valueSetDefs.forEach((def) => {
          if (def?.id) {
            if (def.id.startsWith("urn:oid:")) {
              const oid = getOidFromString(def.id, "QDM");
              uniqueOids.add(oid);
            } else {
              uniqueOids.add(def?.id);
            }
          }
        });
      }
    });
    return _.map(Array.from(uniqueOids), (id: string) => ({
      ["oid"]: id,
    }));
  }

  /**
   * Extract the ValueSet URLs used in measure & including libraries
   */
  getValueSetUrlsFromBundle(measureBundle: Bundle): FhirValueSetSearchParams[] {
    if (measureBundle?.entry) {
      return measureBundle.entry
        .filter((entry) => entry.resource?.resourceType === "Library")
        .reduce((allVs, library) => {
          const libraryResource = library.resource as Library;
          // TODO: this should be taken from dataRequirements. Using relatedArtifacts temporarily
          // TODO: release and version not supported
          const libVs = libraryResource.relatedArtifact?.reduce(
            (libVs, artifact) => {
              if (
                artifact?.resource &&
                artifact.resource.includes("/ValueSet/")
              ) {
                libVs.push({ url: artifact.resource });
              }
              return libVs;
            },
            [] as FhirValueSetSearchParams[]
          );
          if (libVs) {
            return allVs.concat(libVs);
          } else {
            return allVs;
          }
        }, [] as FhirValueSetSearchParams[]);
    }
    return [];
  }

  getFhirValueSetsForDRCs(measureBundle: Bundle): FhirValueSet[] {
    const drcValueSets = [];
    const cqlCodeWithCodeSystemOid: CQLCodeWithCodeSystemOid[] =
      this.getFhirCqlCodesForDRCs(measureBundle);
    if (cqlCodeWithCodeSystemOid) {
      cqlCodeWithCodeSystemOid.forEach(({ cqlCode, codeSystemOid }) => {
        const drcOid = `drc-${md5(
          cqlCode.system + cqlCode.code + cqlCode.version
        )}`;
        const valueSet = {
          id: drcOid,
          version: cqlCode.version,
          expansion: {
            contains: [
              {
                code: cqlCode.code,
                system: cqlCode.system,
                version: cqlCode.version,
                display: cqlCode.display,
              },
            ],
          },

          url: drcOid,
          title: cqlCode.display,
          name: cqlCode.display,
        };
        drcValueSets.push(valueSet);
      });
    }

    return drcValueSets;
  }

  getOidFromString(oidString: string): string {
    const oidRegex = /[0-2](\.(0|[1-9][0-9]*))+/;
    const match = oidString?.match(oidRegex);
    if (match) {
      return match[0];
    }
    return null;
  }

  getValueSetsForDRCs(cqmMeasure: CqmMeasure): FhirValueSet[] {
    const drcValueSets = [];
    const cqlCodeWithCodeSystemOid: CQLCodeWithCodeSystemOid[] =
      this.getCqlCodesForDRCs(cqmMeasure);
    if (cqlCodeWithCodeSystemOid) {
      cqlCodeWithCodeSystemOid.forEach(({ cqlCode, codeSystemOid }) => {
        const drcOid = this.getDrcOid(cqmMeasure, cqlCode.code);
        const valueSet = {
          oid:
            drcOid ??
            `drc-${md5(cqlCode.system + cqlCode.code + cqlCode.version)}`,
          version: cqlCode.version,
          concepts: [
            {
              code: cqlCode.code,
              code_system_oid: codeSystemOid,
              code_system_name: cqlCode.system,
              code_system_version: cqlCode.version,
              display_name: cqlCode.display,
            },
          ],
          display_name: cqlCode.display,
        };
        drcValueSets.push(valueSet);
      });
    }
    return drcValueSets;
  }

  getFhirCqlCodesForDRCs(measureBundle: Bundle): CQLCodeWithCodeSystemOid[] {
    const cqlCodeWithCodeSystemOid: CQLCodeWithCodeSystemOid[] = [];
    measureBundle?.entry
      ?.filter((entry) => entry.resource?.resourceType === "Measure")
      .forEach((measure) => {
        const measureResource = measure.resource as FhirMeasure;
        measureResource.contained
          ?.filter((libraryEntry) => libraryEntry.resourceType === "Library")
          .forEach((library) => {
            const libraryResource = library as Library;

            const codeDefs = libraryResource?.extension?.filter((ext) =>
              ext.url.endsWith("directReferenceCode")
            );
            if (!_.isEmpty(codeDefs)) {
              codeDefs.forEach((def) => {
                const cqlCode = new CQL.Code(
                  def?.valueCoding.code, //code
                  def.valueCoding.system, //system
                  def.valueCoding.version ? def.valueCoding.version : "N/A", //version,
                  def.valueCoding.display //display
                );
                cqlCodeWithCodeSystemOid.push({
                  cqlCode: cqlCode,
                  codeSystemOid: def.valueCoding.system,
                });
              });
            }
          });
      });
    return cqlCodeWithCodeSystemOid;
  }

  getCqlCodesForDRCs(cqmMeasure: CqmMeasure): CQLCodeWithCodeSystemOid[] {
    const cqlCodeWithCodeSystemOid: CQLCodeWithCodeSystemOid[] = [];
    cqmMeasure?.cql_libraries?.forEach((library) => {
      const codeDefs = library?.elm?.library?.codes?.def;
      const codeSystemDefs = library?.elm?.library?.codeSystems?.def;
      if (!_.isEmpty(codeDefs)) {
        codeDefs.forEach((def) => {
          // find associated CodeSystem for this code, so that we can get codeSystem oid
          const codeSystem = codeSystemDefs.find(
            (cs) => cs.name === def.codeSystem.name
          );
          const csVersion = codeSystem.version ? codeSystem.version : "N/A";
          const cqlCode = new CQL.Code(
            def?.id, //code
            def.codeSystem.name, //system
            csVersion, //version,
            def.display //display
          );
          cqlCodeWithCodeSystemOid.push({
            cqlCode: cqlCode,
            codeSystemOid: codeSystem.id,
          });
        });
      }
    });
    return cqlCodeWithCodeSystemOid;
  }

  getDrcOid(cqmMeasure: CqmMeasure, code: string): string {
    const find = cqmMeasure?.source_data_criteria?.find(
      (source) => source.codeId === code
    );
    return find?.desc;
  }

  async getManifestList() {
    return await axios.get(`${this.baseUrl}/terminology/manifest-list`, {
      headers: {
        Authorization: `Bearer ${this.getAccessToken()}`,
      },
    });
  }

  async getValueSet(
    locator: string,
    loggedInUMLS: boolean,
    model: string,
    oid?: string,
    valueSetUrls?: string[]
  ): Promise<ValueSet> {
    if (!loggedInUMLS) {
      return {
        resourceType: "ValueSet",
        id: oid,
        url: locator,
        status: "unauthorized",
        errorMsg: "Please log in to UMLS",
      };
    }
    const isFhirModel = !!model && model !== "QDM";
    try {
      if (isFhirModel) {
        const cleanUrl = (url: string): string =>
          url.replace(/^['"]+|['"]+$/g, "").trim();
        const providedUrls = (valueSetUrls ?? []).filter((url) => !!url);
        const cleanedUrls =
          providedUrls.length > 0
            ? providedUrls.map(cleanUrl)
            : [cleanUrl(oid || "")];

        const response = await axios.put(
          `${this.baseUrl}/terminology/value-sets/fhir`,
          {
            profile: "",
            includeDraft: "true",
            activeOnly: "true",
            includeExpansion: false,
            valueSetParams: cleanedUrls.map((url) => ({ url })),
          } as ValueSetsSearchCriteria,
          {
            headers: {
              Authorization: `Bearer ${this.getAccessToken()}`,
              "Content-Type": "application/json",
            },
          }
        );
        return response.data as ValueSet;
      }

      const response = await axios.get(`${this.baseUrl}/vsac/valueset`, {
        headers: {
          Authorization: `Bearer ${this.getAccessToken()}`,
          "Content-Type": "text/plain",
        },
        params: {
          oid: oid,
        },
        timeout: 15000,
      });
      return response.data as ValueSet;
    } catch (error: any) {
      const message =
        error.message + " for oid = " + oid + " location = " + locator;
      return {
        resourceType: "ValueSet",
        id: oid,
        url: locator,
        status: error.status,
        errorMsg: message,
      };
    }
  }

  async getValueSets(
    page = 0,
    limit = 10,
    sortInfo?: string,
    searchTerm?: string
  ): Promise<Page<ValueSetDisplayForAdmin>> {
    const params: Record<string, string | number> = {
      page,
      limit,
    };

    if (sortInfo) {
      params.sortInfo = sortInfo;
    }

    if (searchTerm) {
      params.searchTerm = searchTerm;
    }

    const response = await axios.get(
      `${this.baseUrl}/terminology/admin/valuesets`,
      {
        headers: {
          Authorization: `Bearer ${this.getAccessToken()}`,
        },
        params,
      }
    );

    return response.data;
  }
  async validateCodes(
    customCqlCodes: CustomCqlCode[],
    loggedInUMLS: boolean,
    model: string
  ): Promise<CustomCqlCode[]> {
    if (!loggedInUMLS) {
      return processCodeSystemErrors(
        customCqlCodes,
        "Please Login to UMLS",
        false
      );
    }
    try {
      const response = await axios.put(
        `${this.baseUrl}/vsac/validations/codes?model=${model}`,
        customCqlCodes,
        {
          headers: {
            Authorization: `Bearer ${this.getAccessToken()}`,
          },
        }
      );
      if (response.status === 200) {
        return response.data;
      } else {
        return processCodeSystemErrors(
          customCqlCodes,
          "Unable to validate code, Please contact HelpDesk",
          false
        );
      }
    } catch (err) {
      return processCodeSystemErrors(
        customCqlCodes,
        "Unable to validate code, Please contact HelpDesk",
        false
      );
    }
  }
  // https://cts.nlm.nih.gov/fhir/ValueSet?usage=VSAC$covid
  async searchValueSets(values): Promise<ValueSetSearchResult> {
    const keys = Object.keys(values);
    let qString = "?";
    for (let i = 0; i < keys.length; i++) {
      if (i !== 0) {
        qString = qString.concat("&");
      }
      const key = keys[i];
      const value = values[key];
      qString = qString.concat(`${key}=${value}`);
    }
    try {
      const response = await axios.get<ValueSetSearchResult>(
        `${this.baseUrl}/terminology/search-value-sets${qString}`,
        {
          headers: {
            Authorization: `Bearer ${this.getAccessToken()}`,
          },
        }
      );
      return response.data;
    } catch (err) {
      console.error("Error retrieving getAllCodeSystems: ", err);
    }
  }

  async checkLogin(): Promise<Boolean> {
    try {
      const resp = await axios.get(
        `${this.baseUrl}/vsac/umls-credentials/status`,
        {
          headers: {
            Authorization: `Bearer ${this.getAccessToken()}`,
            "Content-Type": "text/plain",
          },
          timeout: 15000,
        }
      );
      return resp.status === 200;
    } catch (error) {
      throw error;
    }
  }

  async deleteValueSet(id: string): Promise<Response> {
    return await axios.delete(
      `${this.baseUrl}/terminology/admin/value-set/${id}`,
      {
        headers: {
          Authorization: `Bearer ${this.getAccessToken()}`,
        },
      }
    );
  }
  async updateValueSet(
    valueSet: UpdateValueSetForAdmin
  ): Promise<ValueSetDisplayForAdmin> {
    try {
      const response = await axios.put(
        `${this.baseUrl}/terminology/admin/value-set`,
        valueSet,
        {
          headers: {
            Authorization: `Bearer ${this.getAccessToken()}`,
          },
        }
      );

      return response.data;
    } catch (error: any) {
      const apiValidationError =
        error.response?.data?.validationErrors?.["/api"];
      if (apiValidationError) {
        throw new Error(apiValidationError);
      }

      let message =
        "An error occurred while updating the value set. Please try again. If the error persists, please contact the help desk.";

      if (error.response?.data?.message) {
        message = `${message}: ${error.response.data.message}`;
      }

      throw new Error(message);
    }
  }

  async addValueSet(
    valueSet: AddValueSetForAdmin
  ): Promise<ValueSetDisplayForAdmin> {
    try {
      const response = await axios.post(
        `${this.baseUrl}/terminology/admin/value-set`,
        valueSet,
        {
          headers: {
            Authorization: `Bearer ${this.getAccessToken()}`,
          },
        }
      );

      return response.data;
    } catch (error: any) {
      const apiValidationError =
        error.response?.data?.validationErrors?.["/api"];
      if (apiValidationError) {
        throw new Error(apiValidationError);
      }

      let message =
        "An error occurred while adding the value set. Please try again. If the error persists, please contact the help desk.";

      if (error.response?.data?.message) {
        message = `${message}: ${error.response.data.message}`;
      }

      throw new Error(message);
    }
  }

  async updateValueSets(ig?: string, version?: string): Promise<void> {
    try {
      await axios.get(
        `${this.baseUrl}/terminology/admin/implementation-guides/update-value-sets`,
        {
          headers: {
            Authorization: `Bearer ${this.getAccessToken()}`,
          },
          params: { ig, version },
        }
      );
    } catch (error: any) {
      if (error.response?.status === 409) {
        throw new Error("VSES Data Update already in progress");
      }

      let message =
        "An error occurred while updating Value Sets. Please try again. If the error persists, please contact the help desk.";
      if (error.response?.data?.message) {
        message = `${message}: ${error.response.data.message}`;
      }
      throw new Error(message);
    }
  }

  async loginUMLS(apiKey: string): Promise<String> {
    try {
      const resp = await axios.post(
        `${this.baseUrl}/vsac/umls-credentials`,
        apiKey,
        {
          headers: {
            Authorization: `Bearer ${this.getAccessToken()}`,
            "Content-Type": "text/plain",
          },
          timeout: 15000,
        }
      );
      if (resp.status === 200) {
        return "status: " + resp.status + " response: " + resp.data;
      }
      return "failure";
    } catch (error) {
      throw error;
    }
  }

  async logoutUMLS(): Promise<Boolean> {
    try {
      const resp = await axios.delete(`${this.baseUrl}/vsac/umls-credentials`, {
        headers: {
          Authorization: `Bearer ${this.getAccessToken()}`,
          "Content-Type": "text/plain",
        },
        timeout: 15000,
      });
      return resp.status === 200;
    } catch (error) {
      console.error("UMLS Logout failed:", error);
      throw error;
    }
  }

  async triggerUpdateCodeSystems(): Promise<void> {
    try {
      return await axios.post(
        `${this.baseUrl}/terminology/admin/trigger-code-system-refresh`,
        {},
        {
          headers: {
            Authorization: `Bearer ${this.getAccessToken()}`,
          },
        }
      );
    } catch (error: any) {
      let message =
        "An error occurred while triggering the code system refresh. Please try again. If the error persists, please contact the help desk.";
      if (error.status === 409) {
        throw new Error(error.response.data);
      }

      if (error.response?.data?.message) {
        message = `${message}: ${error.response.data.message}`;
      }

      throw new Error(message);
    }
  }

  async getCodeSystemJobStatus(): Promise<CodeSystemJobState | undefined> {
    const response = await axios.get<CodeSystemJobState>(
      `${this.baseUrl}/terminology/admin/code-system-job-status`,
      {
        headers: {
          Authorization: `Bearer ${this.getAccessToken()}`,
        },
      }
    );
    // 204 (no job has run yet) has an empty body
    return response.data || undefined;
  }

  async getFailedCodeSystemRuns(
    numberOfRuns = 4,
    signal?: AbortSignal
  ): Promise<FailedCodeSystemRun[]> {
    try {
      const response = await axios.get<FailedCodeSystemRun[]>(
        `${this.baseUrl}/terminology/admin/code-system-job-failures`,
        {
          headers: {
            Authorization: `Bearer ${this.getAccessToken()}`,
          },
          params: { runs: numberOfRuns },
          signal,
        }
      );
      return response.data ?? [];
    } catch (err) {
      if (
        err instanceof Error &&
        (err.name === "CanceledError" || err.name === "AbortError")
      ) {
        throw err;
      }
      console.error("Unable to retrieve the failed code systems", err);
      throw new Error(
        "Unable to retrieve the failed code systems for recent update job runs."
      );
    }
  }

  async exportCodeSystems(
    exportRequest: Record<string, unknown> = {},
    signal?: AbortSignal
  ): Promise<Blob> {
    try {
      const response = await axios.put<Blob>(
        `${this.baseUrl}/terminology/admin/codesystems/export`,
        exportRequest,
        {
          headers: {
            Authorization: `Bearer ${this.getAccessToken()}`,
            Accept:
              "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          },
          responseType: "blob",
          signal,
        }
      );
      return response.data;
    } catch (err) {
      console.error("Unable to export the code systems", err);
      throw new Error("Unable to export the code systems.");
    }
  }

  async getCodeSystems(
    page = 0,
    limit = 10,
    sortInfo?: string,
    filterField?: string,
    searchText?: string
  ): Promise<Page<CodeSystem>> {
    const params: Record<string, string | number> = {
      page,
      limit,
    };

    if (sortInfo) {
      params.sortInfo = sortInfo;
    }

    if (filterField) {
      params.filterField = filterField;
    }

    if (searchText) {
      params.searchText = searchText;
    }

    const response = await axios.get(
      `${this.baseUrl}/terminology/admin/codesystems`,
      {
        headers: {
          Authorization: `Bearer ${this.getAccessToken()}`,
        },
        params,
      }
    );

    return response.data;
  }

  async createCodeSystem(
    codeSystem: CreateCodeSystemRequest
  ): Promise<CodeSystem> {
    const response = await axios.post(
      `${this.baseUrl}/terminology/admin/code-system`,
      codeSystem,
      {
        headers: {
          Authorization: `Bearer ${this.getAccessToken()}`,
        },
      }
    );
    return response.data;
  }

  async updateCodeSystem(
    id: string,
    codeSystem: CreateCodeSystemRequest
  ): Promise<CodeSystem> {
    const response = await axios.put(
      `${this.baseUrl}/terminology/admin/code-system/${id}`,
      codeSystem,
      {
        headers: {
          Authorization: `Bearer ${this.getAccessToken()}`,
        },
      }
    );
    return response.data;
  }

  async deleteCodeSystem(id: string): Promise<void> {
    await axios.delete(`${this.baseUrl}/terminology/admin/code-system/${id}`, {
      headers: {
        Authorization: `Bearer ${this.getAccessToken()}`,
      },
    });
  }

  async getValueSetExpansionByUrlAndVersion(
    url: string,
    version: string
  ): Promise<ValueSetExpansionResult> {
    const response = await axios.get(
      `${this.baseUrl}/terminology/value-set/expand`,
      {
        headers: {
          Authorization: `Bearer ${this.getAccessToken()}`,
        },
        params: {
          url,
          version,
        },
      }
    );
    return response.data;
  }
}

const processCodeSystemErrors = (
  cqlCodes: CustomCqlCode[],
  errorMessage: string,
  valid: boolean
): CustomCqlCode[] => {
  return cqlCodes.map((code) => {
    return {
      ...code,
      errorMessage: errorMessage,
      valid: valid,
      ...(code.codeSystem && {
        codeSystem: {
          ...code.codeSystem,
          errorMessage: errorMessage,
          valid: valid,
        },
      }),
    };
  });
};

axios.interceptors.response.use((response) => {
  return response;
}, wafIntercept);

export default function useTerminologyServiceApi(): TerminologyServiceApi {
  const { terminologyService } = useServiceConfig();
  const { baseUrl } = terminologyService;
  const { getAccessToken } = useOktaTokens();
  return new TerminologyServiceApi(baseUrl, getAccessToken);
}
