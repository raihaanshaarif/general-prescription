"use client";

/**
 * TeethCross - Displays teeth identification in the standard dental cross/plus format
 * 
 * Layout:
 *   ULT  |  URT
 *  ------+------
 *   LLT  |  LRT
 */

interface TeethCrossProps {
  ult: string;
  urt: string;
  llt: string;
  lrt: string;
  size?: "sm" | "md" | "lg";
}

export function TeethCross({ ult, urt, llt, lrt, size = "md" }: TeethCrossProps) {
  const sizeStyles = {
    sm: { width: "80px", height: "50px", fontSize: "11px" },
    md: { width: "120px", height: "70px", fontSize: "13px" },
    lg: { width: "160px", height: "90px", fontSize: "15px" },
  };

  const s = sizeStyles[size];

  return (
    <div
      style={{
        width: s.width,
        height: s.height,
        position: "relative",
        flexShrink: 0,
        display: "inline-block",
      }}
    >
      {/* Vertical line */}
      <div
        style={{
          position: "absolute",
          left: "50%",
          top: 0,
          bottom: 0,
          width: "2px",
          backgroundColor: "#1f2937",
          transform: "translateX(-50%)",
        }}
      />
      {/* Horizontal line */}
      <div
        style={{
          position: "absolute",
          top: "50%",
          left: 0,
          right: 0,
          height: "2px",
          backgroundColor: "#1f2937",
          transform: "translateY(-50%)",
        }}
      />
      {/* ULT - top left */}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          width: "50%",
          height: "50%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: s.fontSize,
          fontWeight: 500,
          paddingRight: "4px",
          paddingBottom: "2px",
        }}
      >
        {ult || ""}
      </div>
      {/* URT - top right */}
      <div
        style={{
          position: "absolute",
          top: 0,
          right: 0,
          width: "50%",
          height: "50%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: s.fontSize,
          fontWeight: 500,
          paddingLeft: "4px",
          paddingBottom: "2px",
        }}
      >
        {urt || ""}
      </div>
      {/* LLT - bottom left */}
      <div
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          width: "50%",
          height: "50%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: s.fontSize,
          fontWeight: 500,
          paddingRight: "4px",
          paddingTop: "2px",
        }}
      >
        {llt || ""}
      </div>
      {/* LRT - bottom right */}
      <div
        style={{
          position: "absolute",
          bottom: 0,
          right: 0,
          width: "50%",
          height: "50%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: s.fontSize,
          fontWeight: 500,
          paddingLeft: "4px",
          paddingTop: "2px",
        }}
      >
        {lrt || ""}
      </div>
    </div>
  );
}
