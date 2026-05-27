export function parseArgs(argv) {
  if (argv[0] === "--help" || argv[0] === "-h") {
    return {
      command: "help",
      profiles: [],
      help: true,
    };
  }

  const [command = "test", ...rest] = argv;
  const options = {
    command,
    profiles: [],
  };

  for (let index = 0; index < rest.length; index += 1) {
    const arg = rest[index];

    if (arg === "--config") {
      options.configPath = rest[++index];
    } else if (arg === "--base-url") {
      options.baseUrl = rest[++index];
    } else if (arg === "--profile") {
      options.profiles.push(rest[++index]);
    } else if (arg === "--report") {
      options.report = rest[++index];
    } else if (arg === "--shape") {
      options.shape = rest[++index];
    } else if (arg === "--section") {
      options.section = rest[++index];
    } else if (arg === "--content-type") {
      options.contentType = rest[++index];
    } else if (arg === "--help" || arg === "-h") {
      options.help = true;
    } else if (options.command === "config" && !options.subcommand) {
      options.subcommand = arg;
    } else if (options.command === "validate" && !options.filePath) {
      options.filePath = arg;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return options;
}
