export function pass(id, message, details = undefined) {
  return result("pass", id, message, details);
}

export function fail(id, message, details = undefined) {
  return result("fail", id, message, details);
}

export function skip(id, message, details = undefined) {
  return result("skip", id, message, details);
}

export function warn(id, message, details = undefined) {
  return result("warn", id, message, details);
}

function result(status, id, message, details) {
  return {
    id,
    status,
    message,
    ...(details === undefined ? {} : { details }),
  };
}
