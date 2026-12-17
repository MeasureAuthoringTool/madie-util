import React, { useCallback, useEffect, useState } from "react";
import { IconButton } from "@mui/material";
import Tooltip from "@mui/material/Tooltip";
import { Measure } from "@madie/madie-models";
import { Upload } from "lucide-react";
import ExportMeasureDialog, {
  ExportType,
} from "../../dialogs/exportMeasureDialog/ExportMeasureDialog";

interface PropTypes {
  measures: Measure[];
  onClick: (exportType: string) => void;
}

export const NOTHING_SELECTED = "Select a measure to export";
export const EXPORT_MEASURE = "Export measure";

export default function ExportAction(props: PropTypes) {
  const { measures, onClick } = props;

  const [disableExportBtn, setDisableExportBtn] = useState(true);
  const [tooltipMessage, setTooltipMessage] = useState(NOTHING_SELECTED);
  const [open, setOpen] = useState(false);

  const validateExportActionState = useCallback(() => {
    // set button state to disabled by default
    setDisableExportBtn(true);
    setTooltipMessage(NOTHING_SELECTED);
    if (measures?.length === 1) {
      setDisableExportBtn(false);
      setTooltipMessage(EXPORT_MEASURE);
    }
  }, [measures]);

  useEffect(() => {
    validateExportActionState();
  }, [measures, validateExportActionState]);

  const handleExport = (exportType: ExportType) => {
    setOpen(false);
    onClick(exportType);
  };

  return (
    <>
      <Tooltip
        data-testid="export-action-tooltip"
        title={tooltipMessage}
        onMouseOver={validateExportActionState}
        arrow
        placement="top"
        slotProps={{
          tooltip: {
            sx: {
              zIndex: 99,
              backgroundColor: "#333",
              "& .MuiTooltip-arrow": {
                color: "#333",
              },
            },
          },
        }}
      >
        <div role="group" style={{ display: "inline-block" }}>
          <IconButton
            onClick={() => setOpen(true)}
            disabled={disableExportBtn}
            data-testid="export-action-btn"
            aria-label={EXPORT_MEASURE}
            aria-haspopup="dialog"
          >
            <Upload size={20} />
          </IconButton>
        </div>
      </Tooltip>
      <ExportMeasureDialog
        open={open}
        measure={measures?.[0]}
        onClose={() => setOpen(false)}
        onExport={handleExport}
      />
    </>
  );
}
