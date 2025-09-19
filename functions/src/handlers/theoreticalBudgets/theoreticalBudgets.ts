import { Request, Response } from "express";
import { google } from "googleapis";
import { initializeColumnMappings } from "../../utils/sheets";
import * as constants from "../../config/constants";
import { getSheetData, appendToSheet, updateSheetData, deleteFromSheet } from "../../utils/sheets";

// Individual handler functions
const handleGET = async (sheets: any, req: Request, res: Response): Promise<void> => {
  try {
    const data = await getSheetData(
      sheets,
      constants.THEORETICAL_BUDGETS_RANGE,
      true // skip header
    );

    if (!data || data.length === 0) {
      res.json([]);
      return;
    }

    const theoreticalBudgets = data.map((row: any[]) => {
      const recurringData = row[5] ? JSON.parse(row[5]) : [];
      return {
        id: row[0] || "",
        name: row[1] || "",
        createdDate: row[2] || "",
        lastModified: row[3] || "",
        createdBy: row[4] || "",
        recurringItems: recurringData,
      };
    });

    res.json(theoreticalBudgets);
  } catch (error) {
    console.error("Error getting theoretical budgets:", error);
    res.status(500).json({ error: "Failed to get theoretical budgets" });
  }
};

const handlePOST = async (sheets: any, req: Request, res: Response): Promise<void> => {
  try {
    const { name, recurringItems, createdBy } = req.body;

    if (!name || !recurringItems) {
      res.status(400).json({ error: "Name and recurring items are required" });
      return;
    }

    const id = `tb_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const now = new Date().toISOString();
    const recurringDataJson = JSON.stringify(recurringItems, null, 2);

    const newRow = [
      id,
      name,
      now, // created date
      now, // last modified
      createdBy || "",
      recurringDataJson,
    ];

    await appendToSheet(sheets, constants.THEORETICAL_BUDGETS_TABLE_NAME, [newRow]);

    const newBudget = {
      id,
      name,
      createdDate: now,
      lastModified: now,
      createdBy: createdBy || "",
      recurringItems,
    };

    res.status(201).json(newBudget);
  } catch (error) {
    console.error("Error creating theoretical budget:", error);
    res.status(500).json({ error: "Failed to create theoretical budget" });
  }
};

const handlePUT = async (sheets: any, req: Request, res: Response): Promise<void> => {
  try {
    // Extract ID from path (e.g., "/tb_1754077800461_oi20j86aw" -> "tb_1754077800461_oi20j86aw")
    const id = req.path.split('/')[1];
    const { name, recurringItems } = req.body;

    if (!name || !recurringItems) {
      res.status(400).json({ error: "Name and recurring items are required" });
      return;
    }

    // Find the row to update
    const data = await getSheetData(
      sheets,
      constants.THEORETICAL_BUDGETS_RANGE,
      true // skip header
    );

    if (!data || data.length === 0) {
      res.status(404).json({ error: "Theoretical budget not found" });
      return;
    }

    const rowIndex = data.findIndex((row: any[]) => row[0] === id);
    if (rowIndex === -1) {
      res.status(404).json({ error: "Theoretical budget not found" });
      return;
    }

    const now = new Date().toISOString();
    const recurringDataJson = JSON.stringify(recurringItems, null, 2);

    const updatedRow = [
      id,
      name,
      data[rowIndex][2], // keep original created date
      now, // update last modified
      data[rowIndex][4], // keep original created by
      recurringDataJson,
    ];

    // Update the row (rowIndex + 2 because of header and 0-based index)
    const range = `${constants.THEORETICAL_BUDGETS_TABLE_NAME}!A${rowIndex + 2}:F${rowIndex + 2}`;
    await updateSheetData(sheets, range, [updatedRow]);

    const updatedBudget = {
      id,
      name,
      createdDate: data[rowIndex][2],
      lastModified: now,
      createdBy: data[rowIndex][4],
      recurringItems,
    };

    res.json(updatedBudget);
  } catch (error) {
    console.error("Error updating theoretical budget:", error);
    res.status(500).json({ error: "Failed to update theoretical budget" });
  }
};

const handleDELETE = async (sheets: any, req: Request, res: Response): Promise<void> => {
  try {
    // Extract ID from path (e.g., "/tb_1754077800461_oi20j86aw" -> "tb_1754077800461_oi20j86aw")
    const id = req.path.split('/')[1];

    // Find the row to delete
    const data = await getSheetData(
      sheets,
      constants.THEORETICAL_BUDGETS_RANGE,
      true // skip header
    );

    if (!data || data.length === 0) {
      res.status(404).json({ error: "Theoretical budget not found" });
      return;
    }

    const rowIndex = data.findIndex((row: any[]) => row[0] === id);
    if (rowIndex === -1) {
      res.status(404).json({ error: "Theoretical budget not found" });
      return;
    }

    // Delete the row (rowIndex + 2 because of header and 0-based index)
    await deleteFromSheet(sheets, constants.THEORETICAL_BUDGETS_TABLE_NAME, rowIndex + 2);

    res.json({ message: "Theoretical budget deleted successfully" });
  } catch (error) {
    console.error("Error deleting theoretical budget:", error);
    res.status(500).json({ error: "Failed to delete theoretical budget" });
  }
};

const handleDuplicateCurrent = async (sheets: any, req: Request, res: Response): Promise<void> => {
  try {
    const { name, createdBy } = req.body;

    if (!name) {
      res.status(400).json({ error: "Name is required" });
      return;
    }

    // Initialize column mappings first
    const { initializeColumnMappings, columnMappings } = await import("../../utils/sheets");
    await initializeColumnMappings(sheets);
    
    // Get current recurring data
    const recurringData = await getSheetData(
      sheets,
      constants.RECURRING_RANGE,
      true // skip header
    );

    if (!recurringData || recurringData.length === 0) {
      res.status(400).json({ error: "No recurring data found to duplicate" });
      return;
    }

    // Convert to recurring items format using column mappings
    const mapping = columnMappings.RECURRING;
    
    const recurringItems = recurringData.map((row: any[]) => ({
      id: row[mapping.ID] || "",
      type: row[mapping.TYPE] || "",
      category: row[mapping.CATEGORY] || "",
      tags: row[mapping.TAGS] ? row[mapping.TAGS].split(",").map((tag: string) => tag.trim()) : [],
      value: parseFloat(row[mapping.VALUE]?.toString().replace(/[$,]/g, '') || '0') || 0,
      description: row[mapping.DESCRIPTION] || "",
      userEmail: createdBy || "",
      itemType: "recurring" as const,
    }));

    // Create the theoretical budget
    const id = `tb_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const now = new Date().toISOString();
    const recurringDataJson = JSON.stringify(recurringItems, null, 2);

    const newRow = [
      id,
      name,
      now, // created date
      now, // last modified
      createdBy || "",
      recurringDataJson,
    ];

    await appendToSheet(sheets, constants.THEORETICAL_BUDGETS_TABLE_NAME, [newRow]);

    const newBudget = {
      id,
      name,
      createdDate: now,
      lastModified: now,
      createdBy: createdBy || "",
      recurringItems,
    };

    res.status(201).json(newBudget);
  } catch (error) {
    console.error("Error duplicating current recurring:", error);
    res.status(500).json({ error: "Failed to duplicate current recurring data" });
  }
};

/**
 * Main theoretical budgets handler
 * @param req - The request object
 * @param res - The response object
 */
export const theoreticalBudgetsHandler = async (req: Request, res: Response) => {
  const SERVICE_ACCOUNT_EMAIL = process.env.SERVICE_ACCOUNT_CLIENT_EMAIL;
  const SERVICE_ACCOUNT_PRIVATE_KEY = process.env.SERVICE_ACCOUNT_PRIVATE_KEY;

  if (!SERVICE_ACCOUNT_EMAIL || !SERVICE_ACCOUNT_PRIVATE_KEY) {
    throw new Error(
      "Service account credentials are not set in environment variables.",
    );
  }

  // Convert escaped newlines in the private key
  const privateKey = SERVICE_ACCOUNT_PRIVATE_KEY.replace(/\\n/g, "\n");
  const SCOPES = [
    "https://www.googleapis.com/auth/spreadsheets",
  ];

  const jwtClient = new google.auth.JWT(
    SERVICE_ACCOUNT_EMAIL,
    undefined,
    privateKey,
    SCOPES,
  );

  const sheets = google.sheets({ version: "v4", auth: jwtClient });

  // CORS settings
  res.set("Access-Control-Allow-Origin", "*");
  res.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS, PUT, DELETE");
  res.set("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    res.status(204).send("");
    return;
  }

  try {
    await initializeColumnMappings(sheets);

    const path = req.path;
    const method = req.method;

    if (path === "/duplicate-current" && method === "POST") {
      await handleDuplicateCurrent(sheets, req, res);
    } else if (path.startsWith("/") && path.split("/").length === 2 && method === "PUT") {
      await handlePUT(sheets, req, res);
    } else if (path.startsWith("/") && path.split("/").length === 2 && method === "DELETE") {
      await handleDELETE(sheets, req, res);
    } else if (method === "GET") {
      await handleGET(sheets, req, res);
    } else if (method === "POST") {
      await handlePOST(sheets, req, res);
    } else {
      res.status(404).json({ error: "Endpoint not found" });
    }
  } catch (error) {
    console.error("Theoretical budgets handler error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};
