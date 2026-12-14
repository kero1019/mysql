const express = require("express");
const mysql2 = require("mysql2/promise");
const app = express();
const port = 3000;

app.use(express.json());

let db = mysql2.createPool({
    host: "localhost",
    user: "root",
    password: "",
    port: 3306,
    database: "retailStore",
    connectionLimit: 4,
    queueLimit: 0,
    waitForConnections: true
})

const bootstrap = async () => {
    try {
        const [data] = await db.execute("SELECT 1+1 AS solution");
        console.log("DataBase Connected Successfully ....")

        app.listen(port, () => {
            console.log(`Server is Running on Port ${port}`);
        })

    } catch (error) {
        console.log("Fail to Connect Database !", error)
    }
}

bootstrap();

const createProductTable = async () => {
    try {
        const query = `
        CREATE TABLE IF NOT EXISTS products (
        P_ID INT AUTO_INCREMENT PRIMARY KEY,
        P_name VARCHAR(200) NOT NULL,
        P_price DECIMAL(10,2) NOT NULL,
        P_stockQuantity INT NOT NULL DEFAULT 0,
        S_supplierID INT NOT NULL,
        CONSTRAINT fk_SupplierID FOREIGN KEY (S_supplierID) REFERENCES suppliers (S_ID) ON DELETE CASCADE ON UPDATE RESTRICT
        )
        `
        const table = await db.execute(query);
    } catch (error) {
        console.log("Fail to Create Product Table", error)
    }
}

const createSupplierTable = async () => {
    try {
        const query = `
        CREATE TABLE IF NOT EXISTS suppliers(
        S_ID INT AUTO_INCREMENT PRIMARY KEY,
        S_name VARCHAR(255) NOT NULL,
        S_contactNumber VARCHAR(15) NOT NULL
        )
        `
        const table = await db.execute(query);
    } catch (error) {
        console.log("Fail to Create Supplier Table", error);
    }
}

const createSaleTable = async () => {
    try {
        const query = `
    CREATE TABLE IF NOT EXISTS sales(
    S_ID INT AUTO_INCREMENT PRIMARY KEY,
    S_quantitySold INT NOT NULL DEFAULT 0,
    S_date DATE NOT NULL,
    P_ID INT NOT NULL,
    CONSTRAINT fk_ProductID FOREIGN KEY (P_ID) REFERENCES products (P_ID) ON DELETE CASCADE ON UPDATE RESTRICT
    )
    `
        const table = await db.execute(query);
    } catch (error) {
        console.log("Fail to Create Sale Table", error);
    }
}

const CreateAllTables = async () => {
    await createSupplierTable()
    await createProductTable();
    await createSaleTable();

}
CreateAllTables();


// Supplier Table APIs
app.post("/supplier", async (req, res) => {
    const { name, contactNumber } = req.body;
    const createQuery = `INSERT INTO  suppliers (S_name , S_contactNumber)  VALUES(?,?)`
    const [data] = await db.execute(createQuery, [name, contactNumber]);
    if (!data.affectedRows) return res.status(400).json({ message: "Fail to Add Supplier" });
    return res.status(201).json({ message: "Supplier Added successfully ", data: data[0] })
})

app.get("/supplier/:char", async(req,res)=>{
    const {char} = req.query;
    console.log(char, `${char}%`);
    const findQuery = `SELECT * FROM suppliers WHERE S_name LIKE ?`;
    const [data] = await db.execute(findQuery,[`${char}%`]);
    if(!data.length) return res.status(404).json({message:"No Suppliers Found"});
    return res.json({message:"Success", data});    
})

app.get("/suppliers", async (req, res) => {
    const findQuery = `SELECT * FROM suppliers`
    const [data] = await db.execute(findQuery);
    if (!data.length) return res.status(404).json({ message: "No Suppliers Found" });
    return res.status(200).json({ message: "Success", data })
})

app.delete("/supplier/:id", async (req, res) => {
    const id = req.params.id;
    const deleteQuery = `DELETE FROM suppliers WHERE S_ID = ?`
    const [data] = await db.execute(deleteQuery, [id]);
    console.log(data);
    if (!data.affectedRows) return res.status(404).json({ message: "Supplier Not Found" });
    return res.status(200).json({ message: "Supplier Deleted Successfully " });
})

app.patch("/supplier/:id", async (req, res) => {
    const { name, contactNumber } = req.body;
    const id = req.params.id;
    const findQuery = `SELECT * FROM  suppliers WHERE S_ID = ?`;
    let [data] = await db.execute(findQuery, [id]);
    if (!data.length) return res.status(404).json({ message: "Supplier Not Found To Update" });

    let fields = [], values = [], allowedFields = ["name", "contactNumber"];
    for (let field of allowedFields) {
        if (req.body[field] !== undefined) {
            fields.push(`S_${field}=?`);
            values.push(req.body[field]);
        }
    }
    console.log(fields.join(", "), values);
    const updateQuery = `UPDATE suppliers SET ${fields.join(", ")} WHERE S_ID = ?`;
    [data] = await db.execute(updateQuery, [...values, id]);
    if (!data.affectedRows) return res.status(400).json({ message: "Fail to update Supplier" });
    return res.status(200).json({ message: "Supplier Updates Successfully " });
})


// Products Table APIs
app.post("/product", async (req, res) => {
    const { name, price, stockQuantity, supplier } = req.body;
    const createQuery = `INSERT INTO products (P_name , P_price, P_stockQuantity ,S_supplierID) VALUES (?,?,?,?)`
    const [data] = await db.execute(createQuery, [name, price, stockQuantity, supplier]);
    if (!data.affectedRows) return res.status(404).json({ message: "Fail to create product" });
    return res.status(201).json({ message: "Product Created Successfully" });
})

app.patch("/product/:name", async (req, res) => {
    const { name } = req.query;
    const { price } = req.body;
    const query = `UPDATE products SET P_price = ? WHERE P_name = ?`;
    const [data] = await db.execute(query, [price, name]);
    if (!data.affectedRows) return res.status(404).json({ message: "Product Not Found" });
    res.status(200).json({ message: "Product price updated successfully" });
});

app.get("/products/reportHighestStock", async (req, res) => {
    const reportQuery = `SELECT * FROM products ORDER BY (p_stockQuantity) DESC LIMIT 1`;
    const [data] = await db.execute(reportQuery);
    return res.status(200).json({message: "Highest stock product retrieved successfully",data});
});

app.get("/products/reportNeverSold", async (req, res) => {
    const reportQuery = `SELECT products.P_ID , products.P_name , sales.S_quantitySold FROM products LEFT JOIN sales ON products.P_ID = sales.P_ID WHERE sales.P_ID IS NULL `;
    const [data] = await db.execute(reportQuery);
    return res.status(200).json({message: "Highest stock product retrieved successfully",data});
});

app.get("/products/reportQuantitySold", async (req, res) => {
    const reportQuery = `SELECT p.P_ID, p.P_name, COALESCE (SUM(s.S_quantitySold),0) AS totalQuantity FROM products p
    LEFT JOIN sales s ON p.P_ID = s.P_ID GROUP BY p.P_ID`;
    const [data] = await db.execute(reportQuery);
    return res.status(200).json({message: "Sales report retrieved successfully",data});
});

app.get("/product/:id", async (req, res) => {
    const id = req.params.id;
    const findQuery = `SELECT * FROM products WHERE P_ID = ?`;
    const [data] = await db.execute(findQuery, [id]);
    if (!data.length) return res.status(404).json({ message: "No Products Found" });
    return res.json({ message: "Success", data });
})

app.get('/products', async (req, res) => {
    const findQuery = `SELECT * FROM products`;
    const [data] = await db.execute(findQuery);
    if (!data.length) return res.status(404).json({ message: "NO Products" });
    return res.json({ message: "Succuss", data })
})

app.delete("/product/:name", async (req, res) => {
    const { name } = req.query;
    console.log(name);
    const deleteQuery = `DELETE FROM products WHERE P_name = ?`;
    const [data] = await db.execute(deleteQuery, [name]);
    if (!data.affectedRows) return res.status(404).json({ message: "No Product To delete" });
    return res.json({ message: `${name} Product Deleted Successfully` });
})

app.delete("/product/:id", async (req, res) => {
    const id = req.params.id;
    const deleteQuery = `DELETE FROM products WHERE P_ID = ?`;
    const [data] = await db.execute(deleteQuery, [id])
    if (!data.affectedRows) res.status(404).json({ message: "NOT FOUND" });
    return res.json({ message: "Product Deleted Successfully " })
})

app.patch("/product/:id", async (req, res) => {
    const { name, price, stockQuantity, supplier } = req.body;
    const id = req.params.id;
    const findQuery = `SELECT * FROM products WHERE P_ID = ?`;
    let [data] = await db.execute(findQuery, [id]);
    if (!data.length) return res.status(404).json({ message: "NO Products with this ID Found to Update" });
    let fields = [], values = [];
    const allowedFields = {
        name: "P_name",
        price: "P_price",
        stockQuantity: "P_stockQuantity",
        supplier: "S_supplierID"
    };
    for (let field in allowedFields) {
        if (req.body[field] !== undefined) {
            fields.push(`${allowedFields[field]} = ?`);
            values.push(req.body[field]);
        }
    }
    const updateQuery = `UPDATE products SET ${fields.join(", ")} WHERE P_ID = ?`;
    [data] = await db.execute(updateQuery, [...values, id]);
    if (!data.affectedRows) return res.status(400).json({ message: "Fail to Update Products" });
    return res.status(200).json({ message: "Product Updated Successfully" });
})


// Sale Table APIs
app.post("/sale", async (req, res) => {
    const { quantitySold, date, productID } = req.body;
    const createQuery = `INSERT INTO sales (S_quantitySold , S_date , P_ID) VALUES (?,?,?)`
    const [data] = await db.execute(createQuery, [quantitySold, date, productID]);
    if (!data.affectedRows) return res.status(400).json({ message: "Fail to Create Sales" })
    return res.json({ message: "Sale Created Successfully" });
})

app.get("/sales/:id", async (req, res) => {
    const id = req.params.id;
    const findQuery = `SELECT * FROM sales WHERE P_ID = ?`
    const [data] = await db.execute(findQuery, [id]);
    if (!data.length) return res.status(404).json({ message: "No Sales Found" });
    return res.json({ message: "Success", data });
})

app.get("/allSales",async(req,res)=>{
    const findQuery = `SELECT p.P_name , s.S_quantitySold , s.S_date FROM sales s JOIN products p ON s.P_ID = p.P_ID`;
    const [data] = await db.execute(findQuery);
    if(!data.length) return res.status(404).json({message:"No Sales Found"});
    return res.json({message:"Success", data});
})

app.get("/sales", async (req, res) => {
    const findQuery = `SELECT * FROM sales`
    const [data] = await db.execute(findQuery);
    if (!data.length) return res.status(404).json({ message: "No Sales Found" });
    return res.json({ message: "Success", data });
})



const addCategoryProductsTable = async () => {
    try {
        const query = `ALTER TABLE products ADD COLUMN Category VARCHAR(200)`;
        await db.execute(query);
        console.log("Category Column Added Successfully ");
    } catch (error) {
        console.log("Fail to add Category Column ", error)
    }
}
// addCategoryProductsTable();

const removeCategoryProductTable = async () => {
    try {
        const query = `ALTER TABLE products DROP COLUMN Category`
        await db.execute(query);
        console.log("Column Deleted Successfully");
    } catch (error) {
        console.log("Fail to Delete Column Category", err)
    }
}
// removeCategoryProductTable();

const modifySuppliersColumn = async () => {
    try {
        const query = `ALTER TABLE suppliers MODIFY COLUMN S_contactNumber VARCHAR(15)`;
        await db.execute(query);
        console.log("Contact Phone Updated Successfully ");
    } catch (error) {
        console.log("Fail to Update Column Contact Number", error)
    }
}
// modifySuppliersColumn();

const modifyProductNameNotNull = async () => {
    try {
        const query = `ALTER TABLE products MODIFY COLUMN P_name VARCHAR(200) NOT NULL`;
        await db.execute(query);
        console.log("Product Name Updated Successfully ");
    } catch (error) {
        console.log("Fail to Updated Product name", error)
    }
}
// modifyProductNameNotNull();

// Question 6
let InitializationScript = async () => {
    try {

        const createQuery = `INSERT INTO  suppliers (S_name , S_contactNumber)  VALUES(?,?)`
        let [data] = await db.execute(createQuery, ["FreshFoods", "01001234567"]);
        let id = data.insertId;
        console.log(data, id);
        const insertProductQuery = `INSERT INTO products (P_name, P_price, P_stockQuantity, S_supplierID)  VALUES
            (?, ?, ?, ?),
            (?, ?, ?, ?),
            (?, ?, ?, ?)`;
        [data] = await db.execute(insertProductQuery, [
            "Milk", 15.00, 50, id,
            "Bread", 10.00, 30, id,
            "Eggs", 20.00, 40, id
        ]);

        const MilkQuery = `SELECT P_ID FROM products WHERE P_name = ? AND S_supplierID = ?`;
        [data] = await db.execute(MilkQuery, ["Milk", id]);
        const milkID = data[0].P_ID;
        const addMilkQuery = `INSERT INTO sales (S_quantitySold, S_date, P_ID) VALUES (?, ?, ?)`;
        [data] = await db.execute(addMilkQuery, [2, "2025-05-20", milkID])

    } catch (error) {
        console.log("Fail to add product", error)
    }
}
// InitializationScript();


const createStoreManager = async () => {
    try {
        const createUserQuery = ` CREATE USER 'store_manager'@'localhost' IDENTIFIED BY '123'`;
        await db.execute(createUserQuery);
        const permissionQuery = `GRANT SELECT, INSERT, UPDATE ON retailstore* TO 'store_manager'@'localhost'`;
        await db.execute(permissionQuery);
        console.log("Store manager created and permissions granted successfully");
    } catch (error) {
        console.log("Error creating store manager:", error);
    }
};
const Revoke = async () => {
    try {
        const revokeQuery = ` Revoke update on retailstore.* from 'store_manager'@'localhost'`;
        await db.execute(revokeQuery);
        console.log("UPDATE permission revoked successfully!");
    } catch (error) {
        console.log("Error revoking UPDATE permission:", error);
    }
};
// createStoreManager();
// Revoke();
const grantDeletePermission = async () => {
    try {
        const grantQuery = `GRANT DELETE ON retailstore.sales TO 'store_manager'@'localhost'`;
        await db.execute(grantQuery);
        console.log("DELETE permission granted successfully!");
    } catch (error) {
        console.log("Error granting DELETE permission:", error);
    }
};

// grantDeletePermission();


app.use((err, req, res, next) => {
    return res.status(500).json({ message: "Internal Server Error", err_message: err.message, stack: err.stack })
})
app.all("{/*dummy}", (req, res) => {
    res.status(404).json({ message: "Rout Not Found" });
})

