import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  MadieDialog,
  MadieSpinner,
} from "@madie/madie-design-system/dist/react";
import useMeasureServiceApi from "../../../../api/useMeasureServiceApi";
import {
  DialogContent,
  Typography,
  Backdrop,
  FormControlLabel,
  Radio,
  RadioGroup,
} from "@mui/material";
import "./ViewHRModal.scss";
interface ModalProps {
  open;
  onClose;
  exportMeasure;
  measureId;
}

const EXPORT_OPTIONS = [
  {
    type: "Executable Export",
    description:
      "An executable export bundles all measure and library resources necessary for an external system to execute the measure as intended",
    detail: { elmErrorSeverity: "Info", bundleType: "export" },
  },
  {
    type: "Publishable Export",
    description:
      "A publishable export provides a clean export of the measure designed for publication and distribution",
    detail: { elmErrorSeverity: "Error", bundleType: "publish" },
  },
];

export default function ViewHRModal(props: ModalProps) {
  const { open, onClose, exportMeasure, measureId } = props;
  const measureServiceApi = useRef(useMeasureServiceApi()).current;
  const [loading, setLoading] = useState(true);
  const [hr, setHr] = useState<string>();
  const [error, setError] = useState<string>();
  const [exportType, setExportType] = useState("");
  const [exporting, setExporting] = useState(false);

  const getHumanReadable = useCallback(
    async (measureId, open) => {
      if (open) {
        setLoading(true);
        if (!measureId) {
          setLoading(false);
          return null;
        } else {
          try {
            setHr(await measureServiceApi.fetchHumanReadable(measureId));
            setLoading(false);
            setError("");
          } catch (e) {
            setHr("");
            setLoading(false);
            setError(
              "The human readable file is not available for this measure.  Contact Help Desk for additional information."
            );
          }
        }
      }
    },
    [measureId, open]
  );

  useEffect(() => {
    getHumanReadable(measureId, open);
  }, [measureId, open]);

  const handleExport = () => {
    setExporting(true);

    const { detail } = EXPORT_OPTIONS.find(({ type }) => type === exportType);
    window.dispatchEvent(new CustomEvent("export-measure", { detail }));
    exportMeasure(detail.elmErrorSeverity);
  };

  return (
    <MadieDialog
      form
      title="Human Readable"
      sx={{
        "#modal-body": {
          h2: {
            borderTop: "1px solid black",
          },
        },
      }}
      dialogProps={{
        id: "view-hr-modal",
        onClose,
        onSubmit: handleExport,
        open,
        maxWidth: "lg",
        fullWidth: true,
        // reset after the modal closes so the next open has no option selected
        TransitionProps: {
          onExited: () => {
            setExportType("");
            setExporting(false);
          },
        },
      }}
      cancelButtonProps={{
        variant: "secondary",
        cancelText: "Close",
        "data-testid": "human-readable-cancel-button",
      }}
      continueButtonProps={{
        variant: "cyan",
        "data-testid": "human-readable-export-button",
        continueText: "Export",
        hidden: error,
        disabled: !exportType || exporting,
      }}
    >
      <DialogContent>
        <div data-testid="hr-modal-container" className="hr-modal-container">
          <Typography>
            {!loading && (
              <div>
                <div
                  className="modal-body"
                  dangerouslySetInnerHTML={{
                    __html: hr,
                  }}
                />
              </div>
            )}

            {error && (
              <div>
                <p>{error}</p>
              </div>
            )}
          </Typography>
        </div>
        {!error && (
          <div className="hr-export-options">
            <p id="hr-export-type-label" className="hr-export-heading">
              Select a download option:
            </p>
            <p>Choose the type of export you want to download.</p>
            <RadioGroup
              row
              aria-labelledby="hr-export-type-label"
              value={exportType}
              onChange={(e) => setExportType(e.target.value)}
            >
              {EXPORT_OPTIONS.map(({ type, description }) => {
                const idBase = type.toLowerCase().replace(" ", "-");
                return (
                  <div
                    key={type}
                    role="presentation"
                    data-testid={`${idBase}-option`}
                    className={`hr-export-option${
                      type === exportType ? " selected" : ""
                    }`}
                    onClick={() => setExportType(type)}
                  >
                    <FormControlLabel
                      value={type}
                      label={type}
                      control={
                        <Radio
                          inputProps={{
                            "aria-describedby": `${idBase}-details`,
                          }}
                        />
                      }
                    />
                    <p id={`${idBase}-details`}>{description}</p>
                  </div>
                );
              })}
            </RadioGroup>
          </div>
        )}
      </DialogContent>
      <Backdrop
        sx={{ color: "#fff", zIndex: (theme) => theme.zIndex.drawer + 1 }}
        open={loading}
      >
        <MadieSpinner style={{ height: 50, width: 50 }} />
      </Backdrop>
    </MadieDialog>
  );
}
