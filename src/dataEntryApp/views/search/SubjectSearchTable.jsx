import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { MaterialReactTable } from "material-react-table";
import { MRTPagination } from "../../../adminApp/Util/MRTPagination.tsx";
import { httpClient as http } from "common/utils/httpClient";
import { Box, Chip, Grid, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import {
  filter,
  find,
  flatten,
  get,
  head,
  isEmpty,
  isNil,
  join,
  map,
  size,
  sortBy,
  uniqBy,
} from "lodash";
import { extensionScopeTypes } from "../../../formDesigner/components/Extensions/ExtensionReducer";
import { ExtensionOption } from "../subjectDashBoard/components/extension/ExtensionOption";
import { AgeUtil } from "openchs-models";
import { useSelector } from "react-redux";
import { selectSubjectTypes } from "../../reducers/metadataReducer";
import SubjectProfilePicture from "../../components/SubjectProfilePicture";
import {
  loadSearchResultsTable,
  saveSearchResultsTable,
  toUsableSearchRequest,
} from "../../reducers/searchFilterReducer";
import { withUserTimeZone } from "common/utils/SearchRequestUtil";

const SubjectSearchTable = ({
  searchRequest: savedSearchRequest,
  organisationConfigs,
  organisationConfigsFailed = false,
}) => {
  const { i18n, t } = useTranslation();
  const subjectTypes = useSelector(selectSubjectTypes);
  const searchFilters = get(
    organisationConfigs,
    "organisationConfig.searchFilters",
  );
  const operationalModules = useSelector(
    (state) => state.dataEntry.metadata.operationalModules,
  );
  const searchRequest = useMemo(
    () =>
      toUsableSearchRequest(
        savedSearchRequest,
        subjectTypes,
        searchFilters,
        operationalModules,
      ),
    [savedSearchRequest, subjectTypes, searchFilters, operationalModules],
  );
  const needsSearchFilters =
    !isEmpty(get(savedSearchRequest, "concept")) ||
    !isEmpty(get(savedSearchRequest, "programs")) ||
    !!get(savedSearchRequest, "notEnrolledInAnyProgram") ||
    !!get(savedSearchRequest, "includeExitedEnrolments");
  const isReadyToSearch =
    !isEmpty(subjectTypes) &&
    (!needsSearchFilters || !isNil(organisationConfigs));
  const searchFiltersFailedToLoad =
    needsSearchFilters && isNil(organisationConfigs) && organisationConfigsFailed;
  const [extensions, setExtensions] = useState();
  const customSearchFields = get(
    organisationConfigs,
    "organisationConfig.searchResultFields",
    [],
  );
  const subjectType = find(
    subjectTypes,
    ({ uuid }) => uuid === get(searchRequest, "subjectType"),
  );
  const isPerson = get(subjectType, "type", "Person") === "Person";

  useEffect(() => {
    setExtensions(
      get(organisationConfigs, "organisationConfig.extensions", []),
    );
  }, [organisationConfigs]);

  const getResultConcepts = (customSearchFields) =>
    map(customSearchFields, ({ searchResultConcepts }) => searchResultConcepts);

  const customColumns = useMemo(() => {
    return isEmpty(subjectType)
      ? getResultConcepts(customSearchFields)
      : getResultConcepts(
          filter(
            customSearchFields,
            ({ subjectTypeUUID }) => subjectTypeUUID === subjectType.uuid,
          ),
        );
  }, [subjectType, customSearchFields]);

  const [data, setData] = useState([]);
  const [totalRecords, setTotalRecords] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [savedTable] = useState(loadSearchResultsTable);
  const [pagination, setPagination] = useState(savedTable.pagination);
  const [sorting, setSorting] = useState(savedTable.sorting);
  const isFirstLoadRef = useRef(true);
  const [lastPageIndex, setLastPageIndex] = useState(null);
  const [rowSelection, setRowSelection] = useState({});

  // Check if there are extensions configured for search results scope
  const hasSearchResultsExtensions = useMemo(() => {
    if (!extensions || isEmpty(extensions)) return false;

    return extensions.some(
      (extension) =>
        extension.extensionScope?.scopeType ===
        extensionScopeTypes.searchResults,
    );
  }, [extensions]);

  const columns = useMemo(
    () => [
      {
        accessorKey: "fullName",
        header: t("name"),
        Cell: ({ row }) => (
          <Grid
            container
            spacing={1}
            direction={"row"}
            sx={{
              alignItems: "center",
            }}
          >
            <Grid>
              <SubjectProfilePicture
                allowEnlargementOnClick={true}
                firstName={row.original.firstName}
                profilePicture={row.original.profilePicture}
                subjectType={null}
                subjectTypeName={row.original.subjectTypeName}
                size={20}
                style={{ margin: "0px" }}
              />
            </Grid>
            <Grid>
              <div>
                <a href={`/#/app/subject?uuid=${row.original.uuid}`}>
                  {row.original.fullName}
                </a>
              </div>
            </Grid>
          </Grid>
        ),
      },
      ...uniqBy(flatten(customColumns), "name").map(({ name }, index) => ({
        accessorKey: name,
        id: `custom-${name}-${index}`,
        header: t(name),
        enableSorting: false,
      })),
      ...(isEmpty(subjectType) && size(subjectTypes) > 1
        ? [
            {
              accessorKey: "subjectType",
              header: t("subjectType"),
              Cell: ({ row }) =>
                row.original.subjectTypeName && t(row.original.subjectTypeName),
            },
          ]
        : []),
      ...(isPerson
        ? [
            {
              accessorKey: "gender",
              header: t("gender"),
              Cell: ({ row }) => row.original.gender && t(row.original.gender),
            },
            {
              id: "age",
              accessorKey: "dateOfBirth",
              header: t("age"),
              Cell: ({ row }) =>
                row.original.dateOfBirth
                  ? AgeUtil.getDisplayAge(row.original.dateOfBirth, i18n)
                  : "",
            },
          ]
        : []),
      {
        accessorKey: "addressLevel",
        header: t("Address"),
        enableSorting: false,
        Cell: ({ row }) => row.original.addressLevel,
      },
      {
        id: "enrolments",
        header: t("enrolments"),
        enableSorting: false,
        Cell: ({ row }) => {
          const enrolments = row.original.enrolments;
          return enrolments
            ? oneEnrolmentPerProgram(enrolments).map((p, key) =>
                isNil(p.programExitDateTime) ? (
                  <Chip
                    key={key}
                    size="small"
                    label={t(p.operationalProgramName)}
                    style={{
                      margin: 2,
                      backgroundColor: p.programColor,
                      color: "white",
                    }}
                  />
                ) : (
                  <Chip
                    key={key}
                    size="small"
                    variant="outlined"
                    label={`${t(p.operationalProgramName)} · ${t("exitedEnrolment")}`}
                    style={{ margin: 2, borderColor: p.programColor }}
                  />
                ),
              )
            : null;
        },
      },
    ],
    [customColumns, subjectType, subjectTypes, isPerson, t, i18n],
  );
  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const firstSubjectTypeUUID = get(head(subjectTypes), "uuid");

      // Create a copy of searchRequest to avoid mutation
      const requestCopy = { ...searchRequest };

      if (isNil(searchRequest.subjectType) && !isNil(firstSubjectTypeUUID)) {
        requestCopy.subjectType = firstSubjectTypeUUID;
      }

      let sortColumn = sorting[0]?.id || null;
      let sortOrder = sorting[0]?.desc ? "desc" : sorting[0]?.id ? "asc" : null;

      // Age is derived from dateOfBirth, so the sort order is inverted.
      if (sortColumn === "dateOfBirth") {
        if (sortOrder === "asc") sortOrder = "desc";
        else if (sortOrder === "desc") sortOrder = "asc";
      }

      const pageElement = {
        pageNumber: pagination.pageIndex,
        numberOfRecordPerPage: pagination.pageSize,
        sortColumn,
        sortOrder,
      };

      requestCopy.pageElement = pageElement;
      const result = await http
        .post("/web/searchAPI/v2", withUserTimeZone(requestCopy))
        .then((res) => res.data);

      const records = result.listOfRecords || [];
      const isFirstLoad = isFirstLoadRef.current;
      isFirstLoadRef.current = false;
      if (isEmpty(records) && pagination.pageIndex > 0) {
        const pageIndex = isFirstLoad ? 0 : pagination.pageIndex - 1;
        if (!isFirstLoad) setLastPageIndex(pageIndex);
        setPagination((prev) => ({ ...prev, pageIndex }));
        return;
      }
      setData(records);
      const totalElements = result.totalElements ?? 0;
      setTotalRecords(totalElements);
    } catch (error) {
      console.error("Failed to fetch data", error);
      setData([]);
      setTotalRecords(0);
    } finally {
      setIsLoading(false);
    }
  }, [pagination, sorting, searchRequest, subjectTypes]);
  useEffect(() => {
    // Only load data if we have a valid searchRequest
    if (
      isReadyToSearch &&
      searchRequest &&
      Object.keys(searchRequest).length > 0
    ) {
      loadData();
    }
  }, [loadData, searchRequest, isReadyToSearch]);

  useEffect(() => {
    saveSearchResultsTable({ pagination, sorting });
  }, [pagination, sorting]);

  useEffect(() => {
    setLastPageIndex(null);
  }, [pagination.pageSize]);

  // Custom pagination handler that also triggers data reload
  const handlePaginationChange = useCallback((newPagination) => {
    setPagination((prev) => {
      const updated =
        typeof newPagination === "function"
          ? newPagination(prev)
          : newPagination;
      return updated.pageIndex === prev.pageIndex &&
        updated.pageSize === prev.pageSize
        ? prev
        : updated;
    });
    setRowSelection({});
  }, []);

  const paginationProps = useMemo(() => {
    if (totalRecords === -1) {
      const reachedEnd =
        data.length < pagination.pageSize ||
        (!isNil(lastPageIndex) && pagination.pageIndex >= lastPageIndex);

      // Handle the case when no records exist
      if (data.length === 0 && pagination.pageIndex === 0) {
        return {
          page: 1,
          perPage: pagination.pageSize,
          total: 0,
          isLoading,
          pageSizeOptions: [10, 15, 20],
          setPage: (page) =>
            handlePaginationChange((prev) => ({
              ...prev,
              pageIndex: page - 1,
            })),
          setPerPage: (perPage) =>
            handlePaginationChange((prev) => ({
              ...prev,
              pageSize: perPage,
              pageIndex: 0,
            })),
          customLabel: "0-0 of 0",
          hasNextPage: false,
        };
      }

      const from = pagination.pageIndex * pagination.pageSize + 1;
      const to = from + data.length - 1;

      return {
        page: pagination.pageIndex + 1,
        perPage: pagination.pageSize,
        total: reachedEnd ? to : -1, // Special case for MRTPagination
        isLoading,
        pageSizeOptions: [10, 15, 20],
        setPage: (page) =>
          handlePaginationChange((prev) => ({ ...prev, pageIndex: page - 1 })),
        setPerPage: (perPage) =>
          handlePaginationChange((prev) => ({
            ...prev,
            pageSize: perPage,
            pageIndex: 0,
          })),
        // Custom display label
        customLabel: reachedEnd
          ? `${from}-${to} of ${to}`
          : `${from}-${to} of more than ${to}`,
        // Disable next if we reached the end
        hasNextPage: !reachedEnd,
      };
    } else {
      // Normal behavior when totalElements is available
      return {
        page: pagination.pageIndex + 1,
        perPage: pagination.pageSize,
        total: totalRecords,
        isLoading,
        pageSizeOptions: [10, 15, 20],
        setPage: (page) =>
          handlePaginationChange((prev) => ({ ...prev, pageIndex: page - 1 })),
        setPerPage: (perPage) =>
          handlePaginationChange((prev) => ({
            ...prev,
            pageSize: perPage,
            pageIndex: 0,
          })),
      };
    }
  }, [
    pagination,
    totalRecords,
    data.length,
    isLoading,
    handlePaginationChange,
    lastPageIndex,
  ]);

  const columnOrder = [
    ...(hasSearchResultsExtensions ? ["mrt-row-select"] : []),
    ...map(columns, (column) => column.id ?? column.accessorKey),
  ];

  if (searchFiltersFailedToLoad) {
    return (
      <Typography color="error" role="alert" sx={{ p: 2 }}>
        {t("somethingWentWrong")}
      </Typography>
    );
  }

  return (
    <MaterialReactTable
      columns={columns}
      data={data}
      manualPagination
      enablePagination={false}
      manualSorting
      onPaginationChange={handlePaginationChange}
      onSortingChange={setSorting}
      rowCount={totalRecords}
      state={{ isLoading, pagination, sorting, rowSelection, columnOrder }}
      onRowSelectionChange={setRowSelection}
      enableRowSelection={hasSearchResultsExtensions}
      enableGlobalFilter={false}
      enableColumnFilters={false}
      renderTopToolbarCustomActions={({ table }) => (
        <Box sx={{ display: "flex", gap: "8px" }}>
          <ExtensionOption
            subjectUUIDs={join(
              map(table.getSelectedRowModel().rows, (row) => row.original.uuid),
              ",",
            )}
            scopeType={extensionScopeTypes.searchResults}
            configExtensions={extensions}
          />
        </Box>
      )}
      renderBottomToolbar={() => <MRTPagination {...paginationProps} />}
    />
  );
};
export default SubjectSearchTable;

export const oneEnrolmentPerProgram = (enrolments) =>
  uniqBy(
    sortBy(enrolments, (enrolment) => !isNil(enrolment.programExitDateTime)),
    (enrolment) => enrolment.operationalProgramName,
  );
