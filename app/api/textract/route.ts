import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import {
  TextractClient,
  AnalyzeDocumentCommand,
} from "@aws-sdk/client-textract";

// Configure AWS Textract client
const textractClient = new TextractClient({
  region: process.env.AWS_REGION || "us-east-1",
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID || "",
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || "",
  },
});

interface ExtractedTodo {
  title: string;
  description?: string;
  status?: string;
}

export async function POST(request: NextRequest) {
  try {
    // Check authentication
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Check AWS credentials
    if (!process.env.AWS_ACCESS_KEY_ID || !process.env.AWS_SECRET_ACCESS_KEY) {
      return NextResponse.json(
        { error: "AWS credentials not configured" },
        { status: 500 }
      );
    }

    const formData = await request.formData();
    const file = formData.get("image") as File;

    if (!file) {
      return NextResponse.json({ error: "No image provided" }, { status: 400 });
    }

    // Check for HEIC format
    const fileName = file.name.toLowerCase();
    const fileType = file.type.toLowerCase();

    if (
      fileName.endsWith(".heic") ||
      fileName.endsWith(".heif") ||
      fileType.includes("heic") ||
      fileType.includes("heif")
    ) {
      return NextResponse.json(
        {
          error: "HEIC_FORMAT",
          message:
            "HEIC format is not supported by AWS Textract. Please convert to JPEG or PNG.",
          instructions: {
            ios: [
              "Open Settings app",
              "Scroll down and tap Camera",
              "Tap Formats",
              "Select 'Most Compatible' (this will save photos as JPEG)",
              "For existing photos: Open Photos app → Select photo → Share → Save as File → Choose JPEG format",
            ],
          },
        },
        { status: 400 }
      );
    }

    // Convert file to buffer
    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    // Call AWS Textract with TABLE analysis
    const command = new AnalyzeDocumentCommand({
      Document: {
        Bytes: buffer,
      },
      FeatureTypes: ["TABLES"],
    });

    const response = await textractClient.send(command);

    // Parse the Textract response
    const extractedTodos = parseTextractResponse(response);

    return NextResponse.json({
      success: true,
      todos: extractedTodos,
      rawResponse: response, // Include for debugging
    });
  } catch (error: any) {
    console.error("Textract error:", error);
    return NextResponse.json(
      {
        error: "Failed to process image",
        details: error.message,
      },
      { status: 500 }
    );
  }
}

function parseTextractResponse(response: any): ExtractedTodo[] {
  const todos: ExtractedTodo[] = [];

  if (!response.Blocks) {
    return todos;
  }

  // Find all TABLE blocks
  const tables = response.Blocks.filter((block: any) => block.BlockType === "TABLE");

  // Create a map of blocks by ID for quick lookup
  const blockMap = new Map();
  response.Blocks.forEach((block: any) => {
    blockMap.set(block.Id, block);
  });

  // Process each table
  tables.forEach((table: any) => {
    const rows: string[][] = [];

    // Get cells from the table
    if (table.Relationships) {
      const cellRelation = table.Relationships.find(
        (rel: any) => rel.Type === "CHILD"
      );

      if (cellRelation && cellRelation.Ids) {
        const cells = cellRelation.Ids.map((id: string) => blockMap.get(id))
          .filter((block: any) => block && block.BlockType === "CELL");

        // Organize cells by row and column
        const cellsByRow = new Map<number, Map<number, string>>();

        cells.forEach((cell: any) => {
          const rowIndex = cell.RowIndex || 0;
          const colIndex = cell.ColumnIndex || 0;

          if (!cellsByRow.has(rowIndex)) {
            cellsByRow.set(rowIndex, new Map());
          }

          // Extract text from cell
          let cellText = "";
          if (cell.Relationships) {
            const wordRelation = cell.Relationships.find(
              (rel: any) => rel.Type === "CHILD"
            );
            if (wordRelation && wordRelation.Ids) {
              const words = wordRelation.Ids.map((id: string) => blockMap.get(id))
                .filter((block: any) => block && block.BlockType === "WORD");
              cellText = words.map((word: any) => word.Text).join(" ");
            }
          }

          cellsByRow.get(rowIndex)?.set(colIndex, cellText.trim());
        });

        // Convert to array of rows
        const sortedRows = Array.from(cellsByRow.keys()).sort((a, b) => a - b);
        sortedRows.forEach((rowIndex) => {
          const rowCells = cellsByRow.get(rowIndex);
          if (rowCells) {
            const sortedCols = Array.from(rowCells.keys()).sort((a, b) => a - b);
            const rowData = sortedCols.map((colIndex) => rowCells.get(colIndex) || "");
            rows.push(rowData);
          }
        });
      }
    }

    // Convert rows to todos (skip header row if it exists)
    const startRow = rows.length > 1 && isHeaderRow(rows[0]) ? 1 : 0;

    for (let i = startRow; i < rows.length; i++) {
      const row = rows[i];
      if (row.length > 0 && row.some(cell => cell.trim())) {
        // First column is typically the title/task
        const title = row[0]?.trim() || "";

        if (title) {
          const todo: ExtractedTodo = {
            title,
            description: row.length > 1 ? row.slice(1).join(" - ").trim() : undefined,
            status: "not started",
          };

          // Remove empty description
          if (!todo.description) {
            delete todo.description;
          }

          todos.push(todo);
        }
      }
    }
  });

  // If no tables found, try to extract LINE blocks as fallback
  if (todos.length === 0) {
    const lines = response.Blocks.filter((block: any) => block.BlockType === "LINE");
    lines.forEach((line: any) => {
      const text = line.Text?.trim();
      if (text && text.length > 0) {
        todos.push({
          title: text,
          status: "not started",
        });
      }
    });
  }

  return todos;
}

function isHeaderRow(row: string[]): boolean {
  // Check if the row contains common header words
  const headerKeywords = [
    "task",
    "todo",
    "description",
    "status",
    "priority",
    "title",
    "name",
    "item",
  ];

  const rowText = row.join(" ").toLowerCase();
  return headerKeywords.some((keyword) => rowText.includes(keyword));
}
