use serde::Serialize;
use thiserror::Error;

#[derive(Debug, Serialize, Clone)]
pub struct ErrorPayload {
    pub code: String,
    pub message: String,
}

#[derive(Debug, Error)]
pub enum AppError {
    #[error("sidecar not found")]
    SidecarNotFound,
    #[error("sidecar launch failed: {0}")]
    SidecarLaunchFailed(String),
    #[error("sidecar exit abnormal")]
    SidecarExitAbnormal,
    #[error("protocol error: {0}")]
    ProtocolError(String),
    #[error("business error {code}: {message}")]
    Business { code: String, message: String },
    #[error("internal error: {0}")]
    Internal(String),
}

impl AppError {
    pub fn payload(&self) -> ErrorPayload {
        match self {
            AppError::SidecarNotFound => ErrorPayload {
                code: "SIDECAR_NOT_FOUND".into(),
                message: self.to_string(),
            },
            AppError::SidecarLaunchFailed(_) => ErrorPayload {
                code: "SIDECAR_LAUNCH_FAILED".into(),
                message: self.to_string(),
            },
            AppError::SidecarExitAbnormal => ErrorPayload {
                code: "SIDECAR_EXIT_ABNORMAL".into(),
                message: self.to_string(),
            },
            AppError::ProtocolError(_) => ErrorPayload {
                code: "PROTOCOL_ERROR".into(),
                message: self.to_string(),
            },
            AppError::Business { code, message } => ErrorPayload {
                code: code.clone(),
                message: message.clone(),
            },
            AppError::Internal(_) => ErrorPayload {
                code: "INTERNAL_ERROR".into(),
                message: self.to_string(),
            },
        }
    }
}
