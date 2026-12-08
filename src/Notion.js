const { Client } = require('@notionhq/client');

class Notion {
  constructor() {
    this.client = new Client({
      auth: process.env.NOTION_TOKEN,
    });
  }

  async getPage(pageId) {
    return this.client.pages.retrieve({ page_id: pageId });
  }

  async getBlock(blockId) {
    return this.client.blocks.retrieve({ block_id: blockId });
  }

  async getChildCount(parentId) {
    const childBlocks = await this.client.blocks.children.list({
      block_id: parentId,
    });
    return childBlocks.results.length;
  }

  async getMostRecentChild(parentId) {
    // TODO: this will only work up  to 100
    const childBlocks = await this.client.blocks.children.list({
      block_id: parentId,
    });

    let base = null;

    // sort based on creation date
    const blocks = childBlocks.results.filter((item) => 'created_time' in item);
    blocks.sort(
      (a, b) => new Date(b.created_time) - new Date(a.created_time),
    );

    blocks.forEach((item) => {
      if (base) {
        return;
      }

      if (item.type === 'child_database') {
        base = item;
      }
    });

    // get the most recently created db
    return base;
  }

  async getDataSourceId(dbId) {
    const db = await this.client.databases.retrieve({ database_id: dbId });
    if (!('data_sources' in db) || db.data_sources.length === 0) {
      throw new Error(`No data source found for database ${dbId}`);
    }
    return db.data_sources[0].id;
  }

  async getDbContents(dbId, sortBy) {
    const contentPages = [];
    const dataSourceId = await this.getDataSourceId(dbId);
    let cursor;

    while (true) {
      const query = {
        data_source_id: dataSourceId,
        start_cursor: cursor,
      };

      // apply sort if necessary
      if (sortBy) {
        query.sorts = [
          {
            property: sortBy,
            direction: 'descending',
          },
        ];
      }

      const { results, next_cursor } = await this.client.dataSources.query(query);
      contentPages.push(...results);
      if (!next_cursor) {
        break;
      }
      cursor = next_cursor;
    }
    return contentPages;
  }

  async getDbSchema(dbId) {
    const dataSourceId = await this.getDataSourceId(dbId);
    return this.client.dataSources.retrieve({
      data_source_id: dataSourceId,
    });
  }

  async createDb(parentId, dbProperties, name) {
    try {
      return await this.client.databases.create({
        parent: {
          type: 'page_id',
          page_id: parentId,
        },
        title: [
          {
            type: 'text',
            text: {
              content: name,
              link: null,
            },
          },
        ],
        initial_data_source: {
          properties: dbProperties,
        },
      });
    } catch (e) {
      return e;
    }
  }

  async createPage(page) {
    try {
      return this.client.pages.create(page);
    } catch (e) {
      return e;
    }
  }

  async updatePage(pageId, page) {
    return this.client.pages.update({
      page_id: pageId,
      ...page,
    });
  }
}

module.exports = Notion;
