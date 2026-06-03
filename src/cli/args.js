export function parseArgs(argv) {
  if (argv[0] === "--help" || argv[0] === "-h") {
    return {
      command: "help",
      profiles: [],
      help: true,
    };
  }

  const [command = "help", ...rest] = argv;
  const options = {
    command,
    profiles: [],
  };

  for (let index = 0; index < rest.length; index += 1) {
    const arg = rest[index];

    if (arg === "--deployment") {
      options.deploymentPath = rest[++index];
    } else if (arg === "--coverage") {
      options.coveragePath = rest[++index];
    } else if (arg === "--results") {
      options.resultsPaths = [...options.resultsPaths ?? [], rest[++index]];
      options.resultsPath = options.resultsPaths.at(-1);
    } else if (arg === "--output") {
      options.outputPath = rest[++index];
    } else if (arg === "--implementation") {
      options.implementation = rest[++index];
    } else if (arg === "--version") {
      options.version = rest[++index];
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
    } else if (arg === "--input") {
      options.filePath = rest[++index];
    } else if (arg === "--assertion") {
      options.assertion = rest[++index];
    } else if (arg === "--result") {
      options.resultPath = rest[++index];
    } else if (arg === "--help" || arg === "-h") {
      options.help = true;
    } else if (["assertions", "capabilities", "catalog", "convert", "shapes", "results"].includes(options.command) && !options.subcommand) {
      options.subcommand = arg;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return options;
}
