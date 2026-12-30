import axios from "./axios-instance";
import useServiceConfig from "./useServiceConfig";

import {
  Measure,
  Group,
  Organization,
  EndorsementOrganization,
  MeasureSet,
  OwnershipType,
  TestCaseConfiguration,
  MeasureSearchCriteria,
  MeasureHistoryActions,
  Acl,
  MeasureListDTO,
  MeasureSearchResult,
  CqlDiffResultDTO,
  LockInfo,
  HtmlDiffResponse,
  SharedUser,
  MeasureCounts,
  DraftValueSetOverride,
} from "@madie/madie-models";
import { AxiosResponse } from "axios";
import useOktaTokens from "../hooks/useOktaTokens";
import _ from "lodash";
import qs from "qs";
import { Bundle } from "fhir/r4";

export interface ModelCapabilityStatement {
  model: string;
  modelShortName: string;
  family: string;
  version: string;
  baseFhirVersion?: string;
  primaryPatientProfile?: string;
  profileDocumentationBaseUrl?: string;
  supportsBuilder: boolean;
  supportsDraftCreation: boolean;
  validationMode: string;
  npmPackageId?: string;
  modelInfoPackageId?: string;
  active: boolean;
}

export class MeasureServiceApi {
  constructor(private baseUrl: string, private getAccessToken: () => string) {}

  async fetchModelCapabilityStatement(
    model: string
  ): Promise<ModelCapabilityStatement | null> {
    try {
      const response = await axios.get<ModelCapabilityStatement>(
        `${this.baseUrl}/model-capability-statements`,
        {
          headers: {
            Authorization: `Bearer ${this.getAccessToken()}`,
          },
          params: { model },
        }
      );
      return response.data;
    } catch (error) {
      console.error(
        `Unable to fetch model capability statement for model ${model}`,
        error
      );
      return null;
    }
  }

  async fetchMeasure(id: string): Promise<Measure> {
    try {
      const response = await axios.get<Measure>(
        `${this.baseUrl}/measures/${id}`,
        {
          headers: {
            Authorization: `Bearer ${this.getAccessToken()}`,
          },
        }
      );
      return response.data;
    } catch (err) {
      const message = `Unable to fetch measure ${id}`;
      console.error(message);
      console.error(err);
      throw new Error(err);
    }
  }

  async getDraftValueSetOverrides(
    measureId: string
  ): Promise<DraftValueSetOverride[]> {
    try {
      const response = await axios.get<DraftValueSetOverride[]>(
        `${this.baseUrl}/measures/${measureId}/draft-value-set-overrides`,
        {
          headers: {
            Authorization: `Bearer ${this.getAccessToken()}`,
          },
        }
      );
      return response.data;
    } catch (error) {
      const message = `Unable to fetch draft value set overrides for measure ${measureId}`;
      console.error(message, error);
      throw new Error(message);
    }
  }

  async updateDraftValueSetOverrides(
    measureId: string,
    draftValueSetOverrides: DraftValueSetOverride[]
  ): Promise<DraftValueSetOverride[]> {
    try {
      const response = await axios.put<DraftValueSetOverride[]>(
        `${this.baseUrl}/measures/${measureId}/draft-value-set-overrides`,
        draftValueSetOverrides ?? [],
        {
          headers: {
            Authorization: `Bearer ${this.getAccessToken()}`,
          },
        }
      );
      return response.data;
    } catch (error) {
      const message = `Unable to update draft value set overrides for measure ${measureId}`;
      console.error(message, error);
      throw new Error(message);
    }
  }

  async fetchMeasureDraftStatuses(
    measureSetIds: string[]
  ): Promise<Record<string, boolean>> {
    try {
      const response = await axios.post<Record<string, boolean>>(
        `${this.baseUrl}/measures/draftstatus`,
        measureSetIds,
        {
          headers: {
            Authorization: `Bearer ${this.getAccessToken()}`,
          },
        }
      );
      return response.data;
    } catch (err) {
      const message = `Unable to fetch measure draft statuses`;
      console.error(message, err);
      throw new Error(message);
    }
  }

  async getMeasuresByMeasureSetId(
    measureSetId: string,
    sortByLatestVersion?: boolean,
    searchCriteria?: MeasureSearchCriteria
  ): Promise<MeasureListDTO[] | undefined> {
    try {
      const response = await axios.put<MeasureListDTO[]>(
        `${this.baseUrl}/measures/byMeasureSetId`,
        searchCriteria,
        {
          headers: {
            Authorization: `Bearer ${this.getAccessToken()}`,
          },
          params: {
            measureSetId: measureSetId,
            sortByLatestVersion: sortByLatestVersion,
          },
        }
      );
      if (response.data) {
        return response.data;
      }
    } catch (err) {
      console.error("Failed to get measures by measure set id ", err);
      throw err;
    }
  }
  async getRecentMeasuresByMeasureSetId(
    measureSetIds: string[]
  ): Promise<Measure[] | undefined> {
    const idsParam = measureSetIds.join(",");
    try {
      const response = await axios.get<Measure[]>(
        `${this.baseUrl}/measures/recentsByMeasureSetId`,
        {
          headers: {
            Authorization: `Bearer ${this.getAccessToken()}`,
          },
          params: {
            measureSetIds: idsParam,
          },
        }
      );
      if (response.data) {
        return response.data;
      }
    } catch (error) {
      console.error(
        "error requesting Measures By multiple measureSetIds ",
        error
      );
      throw error;
    }
  }

  async fetchMeasures(
    ownershipType: OwnershipType,
    limit: string | number = 25,
    page: number = 0,
    sort: string = "lastModifiedAt",
    direction: string = "DESC",
    signal
  ): Promise<MeasureSearchResult> {
    try {
      limit = limit === "All" ? 1000 : limit; // if limit is "All", set it to a high number to fetch all results
      const response = await axios.get<MeasureSearchResult>(
        `${this.baseUrl}/measures`,
        {
          headers: {
            Authorization: `Bearer ${this.getAccessToken()}`,
          },
          params: {
            ownershipType,
            limit,
            page,
            sort,
            direction,
          },
          signal,
        }
      );
      return response.data;
    } catch (err) {
      if (err.message === "canceled") {
        throw new Error(err.message);
      }
      const message = `Unable to fetch measures`;
      console.error(message);
      console.error(err);

      throw new Error(message);
    }
  }

  async fetchMeasuresByIds(measureIds: string[]): Promise<MeasureListDTO[]> {
    try {
      const response = await axios.post<MeasureListDTO[]>(
        `${this.baseUrl}/measures/by-ids`,
        measureIds,
        {
          headers: {
            Authorization: `Bearer ${this.getAccessToken()}`,
          },
        }
      );

      return response.data;
    } catch (err) {
      const message = `Unable to fetch measures by IDs`;
      console.error(message, err);
      throw new Error(message);
    }
  }

  async deleteMeasure(id: string): Promise<AxiosResponse<Measure>> {
    return await axios.delete<Measure>(
      `${this.baseUrl}/measures/${id}/delete`,
      {
        headers: {
          Authorization: `Bearer ${this.getAccessToken()}`,
        },
      }
    );
  }

  async adminDeleteMeasure(
    id: string,
    ownerHarpId: string
  ): Promise<AxiosResponse<Measure>> {
    return await axios.delete<Measure>(`${this.baseUrl}/admin/measures/${id}`, {
      headers: {
        Authorization: `Bearer ${this.getAccessToken()}`,
        harpId: ownerHarpId,
      },
    });
  }

  async createGroup(group: Group, measureId: string): Promise<Group> {
    try {
      const response = await axios.post<Group>(
        `${this.baseUrl}/measures/${measureId}/groups`,
        group,
        {
          headers: {
            Authorization: `Bearer ${this.getAccessToken()}`,
          },
        }
      );
      if (response?.data) {
        const responseData = JSON.stringify(response.data);
        if (responseData.includes("Request Rejected")) {
          throw new Error("failure create group");
        }
      }
      return response.data;
    } catch (err) {
      const message = this.buildErrorMessage(
        err,
        "Failed to create the group."
      );
      console.error(message, err);
      throw new Error(message);
    }
  }

  async deleteMeasureGroup(
    groupId: string,
    measureId: string
  ): Promise<Measure> {
    try {
      if (groupId && measureId) {
        const response = await axios.delete(
          `${this.baseUrl}/measures/${measureId}/groups/${groupId}`,
          {
            headers: {
              Authorization: `Bearer ${this.getAccessToken()}`,
            },
          }
        );
        return response.data;
      } else {
        console.error("Group or Measure Id cannot be null");
        throw new Error("Group or Measure Id cannot be null");
      }
    } catch (err) {
      const message = this.buildErrorMessage(
        err,
        err.status === 423
          ? err?.response?.data?.message
          : "Failed to delete the measure group."
      );
      console.error(message, err);
      throw new Error(message);
    }
  }

  async associateCmsId(
    qiCoreMeasureId: string,
    qdmMeasureId: string,
    copyMetaData: boolean
  ): Promise<MeasureSet> {
    const response = await axios.put<MeasureSet>(
      `${this.baseUrl}/measures/cms-id-association`,
      {},
      {
        headers: {
          Authorization: `Bearer ${this.getAccessToken()}`,
        },
        params: {
          qiCoreMeasureId,
          qdmMeasureId,
          copyMetaData,
        },
      }
    );
    return response.data;
  }

  async updateGroup(group: Group, measureId: string): Promise<Group> {
    try {
      const response = await axios.put<Group>(
        `${this.baseUrl}/measures/${measureId}/groups`,
        group,
        {
          headers: {
            Authorization: `Bearer ${this.getAccessToken()}`,
          },
        }
      );
      if (response?.data) {
        const responseData = JSON.stringify(response.data);
        if (responseData.includes("Request Rejected")) {
          throw new Error("failure update group");
        }
      }
      return response.data;
    } catch (err) {
      const message = this.buildErrorMessage(
        err,
        err.status === 423
          ? err?.response?.data?.message
          : "Failed to update the group."
      );
      console.error(message, err);
      throw new Error(message);
    }
  }

  buildErrorMessage(err, baseMessage): string {
    let errorMessage = undefined;
    if (err?.response?.status === 400) {
      if (err.response.data?.validationErrors?.group) {
        errorMessage =
          "Missing required populations for selected scoring type.";
      } else if (err.response.data.message) {
        errorMessage = err.response.data.message;
      }
    }
    return errorMessage ? errorMessage : baseMessage;
  }

  async getAllPopulationBasisOptions(): Promise<string[]> {
    try {
      const response = await axios.get<string[]>(
        `${this.baseUrl}/populationBasisValues`,
        {
          headers: {
            Authorization: `Bearer ${this.getAccessToken()}`,
          },
        }
      );
      if (response?.data.length < 1) {
        throw new Error("Unable to fetch population basis options");
      }
      return response?.data;
    } catch (err) {
      const message = this.buildErrorMessage(
        err,
        "Unable to fetch population basis options"
      );
      throw new Error(message);
    }
  }

  async getAllOrganizations(): Promise<Organization[]> {
    try {
      const response = await axios.get<Organization[]>(
        `${this.baseUrl}/organizations`,
        {
          headers: {
            Authorization: `Bearer ${this.getAccessToken()}`,
          },
        }
      );
      if (response?.data.length < 1) {
        throw new Error("Unable to fetch organizations");
      }
      return response?.data;
    } catch (err) {
      const message = this.buildErrorMessage(
        err,
        "Unable to fetch organizations"
      );
      throw new Error(message);
    }
  }

  async getAllEndorsers(): Promise<EndorsementOrganization[]> {
    try {
      const response = await axios.get<EndorsementOrganization[]>(
        `${this.baseUrl}/endorsements`,
        {
          headers: {
            Authorization: `Bearer ${this.getAccessToken()}`,
          },
        }
      );
      if (response?.data.length < 1) {
        throw new Error("Unable to fetch endorsers");
      }
      return response?.data;
    } catch (err) {
      const message = this.buildErrorMessage(err, "Unable to fetch endorsers");
      throw new Error(message);
    }
  }

  getReturnTypesForAllCqlDefinitions(elmJson: string): {
    [key: string]: string;
  } {
    if (!elmJson) {
      return {};
    }

    const elm = JSON.parse(elmJson);
    const definitions = elm.library?.statements?.def;
    if (definitions) {
      return definitions.reduce((returnTypes, definition) => {
        const returnType = {};
        const name = _.camelCase(_.trim(definition.name));
        if (definition.resultTypeName) {
          returnType[name] = definition.resultTypeName?.split("}")[1];
        } else if (definition.resultTypeSpecifier) {
          for (const key in definition.resultTypeSpecifier) {
            if (
              definition.resultTypeSpecifier[key]?.type === "NamedTypeSpecifier"
            ) {
              returnType[name] =
                definition.resultTypeSpecifier[key].name?.split("}")[1];
            }
          }
        }
        // default to NA
        if (!returnType[name]) {
          returnType[name] = "NA";
        }
        return {
          ...returnTypes,
          ...returnType,
        };
      }, {});
    }

    return {};
  }

  getReturnTypesForAllCqlFunctions(elmJson: string): {
    [key: string]: string;
  } {
    if (!elmJson) {
      return {};
    }

    const elm = JSON.parse(elmJson);
    const functions = elm.library?.statements?.def?.filter(
      (func) => func.type === "FunctionDef"
    );

    if (functions) {
      return functions.reduce((returnTypes, func) => {
        const returnType = {};
        const name = _.camelCase(_.trim(func.name));
        if (
          func?.operand.length === 1 &&
          _.camelCase(
            func.operand[0].operandTypeSpecifier?.name?.split("}")[1]
          ) !== "boolean"
        ) {
          const operandSpecifier = func.operand[0].operandTypeSpecifier;
          // argument type that we are checking must match population basis
          // discarding list and interval as valid because we don't have any suitable value for them in population basis
          if (
            operandSpecifier?.name &&
            operandSpecifier?.type === "NamedTypeSpecifier"
          ) {
            returnType[name] = operandSpecifier?.name?.split("}")[1];
          } else {
            returnType[name] = "N/A";
          }
        } else if (func?.operand.length < 1) {
          returnType[name] = "Boolean";
        } else {
          returnType[name] = "N/A";
        }
        return {
          ...returnTypes,
          ...returnType,
        };
      }, {});
    }

    return {};
  }

  async searchMeasuresByCriteria(
    ownershipTypes: OwnershipType[],
    limit: string | number = 25,
    page: number = 0,
    sort: string = "lastModifiedAt",
    direction: string = "DESC",
    searchCriteria: MeasureSearchCriteria,
    abortController: AbortController
  ): Promise<MeasureSearchResult> {
    try {
      limit = limit === "All" ? 1000 : limit; // if limit is "All", set it to a high number to fetch all results
      const response = await axios.put<MeasureSearchResult>(
        `${this.baseUrl}/measures/searches`,
        searchCriteria,
        {
          headers: {
            Authorization: `Bearer ${this.getAccessToken()}`,
            "Content-Type": "application/json",
          },
          params: {
            ownershipTypes,
            limit,
            page,
            sort,
            direction,
          },
          // Serialize ownershipTypes array as repeated params (?ownershipTypes=OWNED&ownershipTypes=SHARED)
          // By default, qs.stringify adds brackets (?ownershipTypes[]=OWNED&ownershipTypes[]=SHARED), which Spring does not parse.
          paramsSerializer: (params) =>
            qs.stringify(params, { arrayFormat: "repeat" }),
          signal: abortController.signal,
        }
      );
      return response.data;
    } catch (err) {
      if (err.message === "canceled") {
        throw new Error(err.message);
      }
      const message = `Unable to search measures`;
      console.error(message);
      console.error(err);
      throw new Error(message);
    }
  }

  async searchMeasuresInReview(
    ownershipTypes: OwnershipType[] = [OwnershipType.ALL],
    limit: string | number = 10,
    page: number = 0,
    sort: string = "lastModifiedAt",
    direction: string = "DESC",
    searchCriteria?: MeasureSearchCriteria,
    abortController?: AbortController
  ): Promise<MeasureSearchResult> {
    try {
      limit = limit === "All" ? 1000 : limit; // if limit is "All", set it to a high number to fetch all results
      const response = await axios.put<MeasureSearchResult>(
        `${this.baseUrl}/measures/reviews/searches`,
        searchCriteria ?? {},
        {
          headers: {
            Authorization: `Bearer ${this.getAccessToken()}`,
            "Content-Type": "application/json",
          },
          params: {
            ownershipTypes,
            limit,
            page,
            sort,
            direction,
          },
          paramsSerializer: (params) =>
            qs.stringify(params, { arrayFormat: "repeat" }),
          signal: abortController?.signal,
        }
      );
      return response.data;
    } catch (err) {
      if (err.message === "canceled") {
        throw new Error(err.message);
      }
      const message = `Unable to search measures in review`;
      console.error(message);
      console.error(err);
      throw new Error(message);
    }
  }

  async getCqlDiff(
    oldMeasureId: string,
    newMeasureId: string
  ): Promise<CqlDiffResultDTO> {
    try {
      const response = await axios.get<CqlDiffResultDTO>(
        `${this.baseUrl}/measures/${oldMeasureId}/compare/${newMeasureId}`,
        {
          headers: {
            Authorization: `Bearer ${this.getAccessToken()}`,
          },
        }
      );
      return response.data;
    } catch (err) {
      console.error("Failed to get CQL diff", err);
      throw err;
    }
  }

  async getSharedMeasures(
    measureIds: string[]
  ): Promise<Record<string, SharedUser[]>> {
    try {
      const response = await axios.get<Record<string, SharedUser[]>>(
        `${this.baseUrl}/measures/shared?measureIds=${measureIds}`,
        {
          headers: {
            Authorization: `Bearer ${this.getAccessToken()}`,
          },
        }
      );
      return response.data;
    } catch (err) {
      console.error("Failed to get shared measures", err);
      throw err;
    }
  }

  async shareMeasures(
    measureUserIdMap: Map<string, string[]>
  ): Promise<Record<string, Acl[]>> {
    try {
      const response = await axios.put<Record<string, Acl[]>>(
        `${this.baseUrl}/measures/shared`,
        Object.fromEntries(measureUserIdMap),
        {
          headers: {
            Authorization: `Bearer ${this.getAccessToken()}`,
          },
        }
      );
      return response.data;
    } catch (err) {
      console.error("Failed to share measures", err);
      throw err;
    }
  }

  async unshareMeasures(
    measureUserIdMap: Map<string, string[]>
  ): Promise<Record<string, Acl[]>> {
    try {
      const response = await axios.put<Record<string, Acl[]>>(
        `${this.baseUrl}/measures/unshared`,
        Object.fromEntries(measureUserIdMap),
        {
          headers: {
            Authorization: `Bearer ${this.getAccessToken()}`,
          },
        }
      );
      return response.data;
    } catch (err) {
      console.error("Failed to unshare measures", err);
      throw err;
    }
  }

  async getSharedAccessReportForMeasures(ids: Array<string>): Promise<Blob> {
    try {
      const response = await axios.put(
        `${this.baseUrl}/admin/measures/shared-access-report`,
        ids,
        {
          headers: {
            Authorization: `Bearer ${this.getAccessToken()}`,
          },
          responseType: "blob",
        }
      );
      return response.data;
    } catch (err) {
      console.error("Failed to export measure access report", err);
      throw err;
    }
  }

  // this expects endpoint should return a success or error message, no content
  async checkValidVersion(
    id: string,
    versionType: string
  ): Promise<AxiosResponse<void>> {
    return await axios.get<void>(
      `${this.baseUrl}/measures/${id}/version?versionType=${versionType}`,
      {
        headers: {
          Authorization: `Bearer ${this.getAccessToken()}`,
        },
      }
    );
  }

  async createVersion(
    id: string,
    versionType: string
  ): Promise<AxiosResponse<Measure>> {
    return await axios.put<Measure>(
      `${this.baseUrl}/measures/${id}/version?versionType=${versionType}`,
      {},
      {
        headers: {
          Authorization: `Bearer ${this.getAccessToken()}`,
        },
      }
    );
  }

  async changeMeasureVersion(
    id: string,
    inCorrectVersion: string,
    draftVersion: string
  ): Promise<Measure> {
    const response = await axios.put<Measure>(
      `${this.baseUrl}/measures/${id}/correct-version`,
      {},
      {
        headers: {
          Authorization: `Bearer ${this.getAccessToken()}`,
        },
        params: {
          inCorrectVersion,
          draftVersion,
        },
      }
    );
    return response.data;
  }

  async correctMeasureVersion(
    id: string,
    inCorrectVersion: string,
    draftVersion: string,
    ownerHarpId: string
  ): Promise<Measure> {
    const response = await axios.put<Measure>(
      `${this.baseUrl}/admin/measures/${id}/correct-version`,
      {},
      {
        headers: {
          Authorization: `Bearer ${this.getAccessToken()}`,
          harpId: ownerHarpId,
        },
        params: {
          inCorrectVersion,
          draftVersion,
        },
      }
    );
    return response.data;
  }

  async cloneMeasure(id: string): Promise<Measure> {
    const response = await axios.post<Measure>(
      `${this.baseUrl}/admin/measures/clone`,
      { measureId: id },
      {
        headers: {
          Authorization: `Bearer ${this.getAccessToken()}`,
        },
      }
    );
    return response.data;
  }

  async checkNextVersionNumber(
    id: string,
    versionType: string
  ): Promise<string | undefined> {
    try {
      const response = await axios.get<string>(
        `${this.baseUrl}/measures/${id}/next-version?versionType=${versionType}`,
        {
          headers: {
            Authorization: `Bearer ${this.getAccessToken()}`,
          },
        }
      );
      return response.data;
    } catch (err) {
      const message = `Unable to calculate next version`;
      console.error(message);
      console.error(err);
    }
  }

  async createCmsId(measureSetId: string): Promise<MeasureSet> {
    try {
      const response = await axios.put<MeasureSet>(
        `${this.baseUrl}/measures/${measureSetId}/create-cms-id`,
        {},
        {
          headers: {
            Authorization: `Bearer ${this.getAccessToken()}`,
          },
        }
      );
      return response.data;
    } catch (err) {
      const message = this.buildErrorMessage(err, "Failed to create cms id.");
      console.error(message, err);
      throw new Error(message);
    }
  }

  async getMeasureExport(
    measureId: string,
    elmErrorSeverity: string,
    signal,
    bundleType = "export"
  ): Promise<AxiosResponse<Blob>> {
    return await axios.get<Blob>(
      `${this.baseUrl}/measures/${measureId}/exports`,
      {
        params: {
          elmErrorSeverity,
          bundleType,
        },
        headers: {
          Authorization: `Bearer ${this.getAccessToken()}`,
        },
        responseType: "blob",
        signal,
      }
    );
  }

  async draftMeasure(
    measureId: string,
    model: string,
    measureName: string
  ): Promise<AxiosResponse<Measure>> {
    return await axios.post<Measure>(
      `${this.baseUrl}/measures/${measureId}/draft`,
      { measureName: measureName, model: model },
      {
        headers: {
          Authorization: `Bearer ${this.getAccessToken()}`,
        },
      }
    );
  }

  async fetchHumanReadable(id: string): Promise<string> {
    try {
      const response = await axios.get<string>(
        `${this.baseUrl}/humanreadable/${id}`,
        {
          headers: {
            Authorization: `Bearer ${this.getAccessToken()}`,
          },
        }
      );
      return response.data;
    } catch (error) {
      const message = `Unable to fetch human readable for ${id}`;
      console.error(message, error);
      throw error;
    }
  }

  async getMeasureCounts(): Promise<MeasureCounts> {
    try {
      const response = await axios.get<MeasureCounts>(
        `${this.baseUrl}/measures/count`,
        {
          headers: {
            Authorization: `Bearer ${this.getAccessToken()}`,
          },
        }
      );
      return response.data;
    } catch (error) {
      const message = `Unable to get measure counts`;
      console.error(message, error);
      throw error;
    }
  }

  async adminSearchMeasuresForUser(
    harpId: string,
    ownershipTypes: OwnershipType[],
    limit: string | number = 10,
    page: number = 0,
    sort: string = "lastModifiedAt",
    direction: string = "DESC",
    searchCriteria?: MeasureSearchCriteria,
    abortController?: AbortController
  ): Promise<MeasureSearchResult> {
    try {
      limit = limit === "All" ? 1000 : limit;
      const response = await axios.put<MeasureSearchResult>(
        `${this.baseUrl}/admin/userProfile/${encodeURIComponent(
          harpId
        )}/measures/searches`,
        searchCriteria ?? {},
        {
          headers: {
            Authorization: `Bearer ${this.getAccessToken()}`,
            "Content-Type": "application/json",
          },
          params: { ownershipTypes, limit, page, sort, direction },
          paramsSerializer: (params) =>
            qs.stringify(params, { arrayFormat: "repeat" }),
          signal: abortController?.signal,
        }
      );
      return response.data;
    } catch (err) {
      if (err.message === "canceled") {
        throw new Error(err.message);
      }
      const message = `Unable to search measures for user ${harpId}`;
      console.error(message, err);
      throw new Error(message);
    }
  }

  async fetchMeasureBundle(
    measure: Measure,
    bundleType = "calculation"
  ): Promise<Bundle> {
    try {
      const response = await axios.get(
        `${this.baseUrl}/measures/${measure.id}/bundle`,
        {
          params: { bundleType },
          headers: {
            Authorization: `Bearer ${this.getAccessToken()}`,
          },
        }
      );
      return response.data;
    } catch (err) {
      console.error("Bundle Error", err?.response);
      throw new Error(
        "An error occurred, please try again. If the error persists, please contact the help desk."
      );
    }
  }

  async updateMeasureTestCaseConfiguration(
    testCaseConfig: TestCaseConfiguration,
    measureId: String
  ): Promise<AxiosResponse<Measure>> {
    return await axios.put<Measure>(
      `${this.baseUrl}/measures/${measureId}/test-case-config`,
      testCaseConfig,
      {
        headers: {
          Authorization: `Bearer ${this.getAccessToken()}`,
        },
      }
    );
  }

  async updateMeasure(measure: Measure): Promise<AxiosResponse<Measure>> {
    return await axios.put<Measure>(
      `${this.baseUrl}/measures/${measure.id}`,
      measure,
      {
        headers: {
          Authorization: `Bearer ${this.getAccessToken()}`,
        },
      }
    );
  }

  async getCqmMeasure(
    measureId: String,
    abortController: AbortController
  ): Promise<Response> {
    try {
      const result = await axios.get(
        `${this.baseUrl}/measures/${measureId}/cqmmeasure`,
        {
          headers: {
            Authorization: `Bearer ${this.getAccessToken()}`,
          },
          signal: abortController.signal,
        }
      );
      return result.data;
    } catch (err) {
      const message = `Unable to retrieve CqmMeasure`;
      console.warn(message);
      throw err;
    }
  }
  async updateMeasureLock(measureId: string): Promise<LockInfo> {
    try {
      const response = await axios.put<LockInfo>(
        `${this.baseUrl}/measures/${measureId}/measure-lock`,
        {},
        {
          headers: {
            Authorization: `Bearer ${this.getAccessToken()}`,
          },
        }
      );
      return response.data;
    } catch (error) {
      throw new Error(error);
    }
  }

  async unlockMeasure(measureId: string): Promise<LockInfo> {
    try {
      const response = await axios.delete<LockInfo>(
        `${this.baseUrl}/measures/${measureId}/measure-lock`,
        {
          headers: {
            Authorization: `Bearer ${this.getAccessToken()}`,
          },
        }
      );
      return response.data;
    } catch (error) {
      throw new Error(error);
    }
  }
  async unlockMeasures(): Promise<string[]> {
    try {
      const response = await axios.delete<string[]>(
        `${this.baseUrl}/measures/unlock`,
        {
          headers: {
            Authorization: `Bearer ${this.getAccessToken()}`,
          },
        }
      );
      return response.data;
    } catch (error) {
      throw new Error(error);
    }
  }
  async transferMeasures(
    measureIds: Array<string>,
    harpId: string,
    retainShareAccess: boolean
  ): Promise<AxiosResponse<string[]>> {
    try {
      const response = await axios.put<string[]>(
        `${this.baseUrl}/measures/transfer`,
        measureIds,
        {
          headers: {
            Authorization: `Bearer ${this.getAccessToken()}`,
            harpId: `${harpId}`,
          },
          params: {
            retainShareAccess,
          },
        }
      );
      return response;
    } catch (err) {
      console.error("Failed to transfer measures", err);
      throw err;
    }
  }

  async getMeasureHistoryLogs(
    measureId: String
  ): Promise<MeasureHistoryActions[]> {
    try {
      const result = await axios.get(
        `${this.baseUrl}/measures/${measureId}/history`,
        {
          headers: {
            Authorization: `Bearer ${this.getAccessToken()}`,
          },
        }
      );
      return result.data;
    } catch (err) {
      const message = `Unable to retrieve Measure History Logs`;
      console.warn(message);
      throw err;
    }
  }
  async checkTestCasesLocked(measureId: string): Promise<boolean> {
    try {
      const response = await axios.get(
        `${this.baseUrl}/measures/${measureId}/test-cases/lock-by-other-user`,
        {
          headers: {
            Authorization: `Bearer ${this.getAccessToken()}`,
          },
        }
      );
      return response.data;
    } catch (error) {
      const message = `Unable to retrieve Test Cases lock info`;
      console.warn(message);
      throw error;
    }
  }

  async getHumanReadableDiff(
    oldMeasureId: string,
    newMeasureId: string
  ): Promise<HtmlDiffResponse> {
    try {
      const response = await axios.get<HtmlDiffResponse>(
        `${this.baseUrl}/html-diff`,
        {
          headers: {
            Authorization: `Bearer ${this.getAccessToken()}`,
          },
          params: {
            oldMeasureId: oldMeasureId,
            newMeasureId: newMeasureId,
          },
        }
      );
      return response.data;
    } catch (err) {
      console.error("Failed to get Human Readable diff", err);
      throw err;
    }
  }
}

export default function useMeasureServiceApi(): MeasureServiceApi {
  const { measureService } = useServiceConfig();
  const { getAccessToken } = useOktaTokens();
  const { baseUrl } = measureService;
  return new MeasureServiceApi(baseUrl, getAccessToken);
}
